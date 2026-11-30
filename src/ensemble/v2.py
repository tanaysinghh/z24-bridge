import argparse
import itertools
import json
import pickle

import numpy as np
from scipy.optimize import minimize_scalar
from scipy.special import log_softmax, logsumexp
from sklearn.metrics import confusion_matrix, f1_score

from src.taxonomy import ADJACENT_SEVERITY, CLASS_TO_GROUP_INDEX, GROUP_MEMBERS, GROUP_NAMES, N_CLASSES
from src.train.common import MODELS_DIR, RESULTS_DIR

SEEDS = [42, 1, 2]
OUT = RESULTS_DIR / "v2"
FROZEN = OUT / "frozen_config.json"
TO_GROUP = np.array(CLASS_TO_GROUP_INDEX)

MEMBERS = {
    "wavenet": {"name": "WaveNet (channels 22-26)", "kind": "torch", "arch": "wavenet", "runs": [f"final/wavenet_s{s}" for s in SEEDS]},
    "inceptiontime": {"name": "InceptionTime (channel 22)", "kind": "torch", "arch": "inceptiontime", "runs": [f"final/inceptiontime_s{s}" for s in SEEDS]},
    "minirocket": {"name": "MiniRocket (channels 22-26)", "kind": "minirocket", "arch": "minirocket", "runs": [f"final/minirocket_s{s}" for s in SEEDS]},
    "wavenet_spec": {"name": "WaveNet + log-PSD branch (channels 22-26)", "kind": "torch", "arch": "wavenet", "runs": [f"v2/wn_spec_s{s}" for s in SEEDS]},
    "inceptiontime_spec": {"name": "InceptionTime + log-PSD branch (channel 22)", "kind": "torch", "arch": "inceptiontime", "runs": [f"v2/it_spec_s{s}" for s in SEEDS]},
    "inceptiontime_mc_spec": {"name": "InceptionTime + log-PSD branch (channels 22-26)", "kind": "torch", "arch": "inceptiontime", "runs": [f"v2/it_mc_spec_s{s}" for s in SEEDS]},
    "psd_lr": {"name": "Log-PSD logistic regression (channels 22-26)", "kind": "psd", "arch": "lr", "runs": ["v2/psd_lr"]},
    "psd_hgb": {"name": "Log-PSD gradient boosting", "kind": "psd", "arch": "hgb", "runs": ["v2/psd_hgb"]},
}
SLOTS = {"wavenet": ["wavenet", "wavenet_spec"], "inceptiontime": ["inceptiontime", "inceptiontime_spec", "inceptiontime_mc_spec"], "minirocket": ["minirocket"]}
ADDONS = ["psd_lr", "psd_hgb"]


def load_preds(run, split):
    path = MODELS_DIR / run / "preds.npz"
    with np.load(path) as f:
        key = f"{split}_logp" if f"{split}_logp" in f.files else f"{split}_scores"
        if key not in f.files:
            return None
        return f[key].astype(np.float64), f[f"{split}_window_segment_id"], f[f"{split}_y"]


def available(member):
    return all((MODELS_DIR / r / "preds.npz").exists() and load_preds(r, "val") is not None for r in MEMBERS[member]["runs"])


def seed_average(score_list, temperature):
    probs = np.mean([np.exp(log_softmax(s / temperature, axis=1)) for s in score_list], axis=0)
    return np.log(np.clip(probs, 1e-12, None))


def fit_temperature(score_list, y):
    def nll(log_t):
        lp = seed_average(score_list, np.exp(log_t))
        return -lp[np.arange(len(y)), y].mean()

    return float(np.exp(minimize_scalar(nll, bounds=(-6, 6), method="bounded").x))


def mixture(logps, weights):
    w = np.asarray(weights, dtype=float)
    w = w / w.sum()
    return logsumexp(np.stack([lp + np.log(wi) for lp, wi in zip(logps, w)]), axis=0)


def full_metrics(window_logp, y, seg):
    seg_ids, inverse = np.unique(seg, return_inverse=True)
    summed = np.zeros((len(seg_ids), window_logp.shape[1]))
    np.add.at(summed, inverse, window_logp)
    seg_y = np.zeros(len(seg_ids), dtype=int)
    seg_y[inverse] = y
    wp, sp = window_logp.argmax(1), summed.argmax(1)
    gm = np.stack([logsumexp(window_logp[:, GROUP_MEMBERS[g]], axis=1) for g in GROUP_NAMES], axis=1)
    gs = np.zeros((len(seg_ids), len(GROUP_NAMES)))
    np.add.at(gs, inverse, gm)
    adj = lambda true, pred: float(np.mean([p in ADJACENT_SEVERITY[t] for t, p in zip(true, pred)]))
    cm = confusion_matrix(seg_y, sp, labels=np.arange(N_CLASSES))
    cmw = confusion_matrix(y, wp, labels=np.arange(N_CLASSES))
    return {
        "window_acc": float((wp == y).mean()),
        "segment_acc": float((sp == seg_y).mean()),
        "window_macro_f1": float(f1_score(y, wp, average="macro")),
        "segment_macro_f1": float(f1_score(seg_y, sp, average="macro")),
        "group_window_acc": float((gm.argmax(1) == TO_GROUP[y]).mean()),
        "group_segment_acc": float((gs.argmax(1) == TO_GROUP[seg_y]).mean()),
        "adjacent_window_acc": adj(y, wp),
        "adjacent_segment_acc": adj(seg_y, sp),
        "recall_segment": (cm.diagonal() / np.maximum(cm.sum(1), 1)).tolist(),
        "recall_window": (cmw.diagonal() / np.maximum(cmw.sum(1), 1)).tolist(),
        "confusion_segment": cm.tolist(),
        "n_windows": int(len(y)),
        "n_segments": int(len(seg_ids)),
    }


def member_split(member, split, temperature, runs=None):
    loaded = [load_preds(r, split) for r in (runs or MEMBERS[member]["runs"])]
    seg, y = loaded[0][1], loaded[0][2]
    for l in loaded[1:]:
        if not np.array_equal(l[1], seg):
            raise ValueError(f"window order mismatch in {member}")
    return seed_average([l[0] for l in loaded], temperature), y, seg


def candidates(members):
    slot_options = [[m for m in SLOTS[s] if m in members] for s in SLOTS]
    addon_sets = [list(c) for k in range(len(ADDONS) + 1) for c in itertools.combinations([a for a in ADDONS if a in members], k)]
    out = []
    for combo in itertools.product(*slot_options):
        for add in addon_sets:
            out.append(list(combo) + add)
    return out


def run_json(run):
    return json.loads((RESULTS_DIR / f"{run}.json").read_text())


def select():
    members = [m for m in MEMBERS if available(m)]
    temps, val, per_member = {}, {}, {}
    for m in members:
        loaded = [load_preds(r, "val") for r in MEMBERS[m]["runs"]]
        y = loaded[0][2]
        temps[m] = fit_temperature([l[0] for l in loaded], y)
        lp, y, seg = member_split(m, "val", temps[m])
        val[m] = (lp, y, seg)
        met = full_metrics(lp, y, seg)
        single = [full_metrics(log_softmax(l[0] / temps[m], axis=1), y, seg) for l in loaded]
        per_member[m] = {
            "name": MEMBERS[m]["name"],
            "temperature": temps[m],
            "seed_averaged": {k: met[k] for k in ("window_acc", "segment_acc", "group_segment_acc", "adjacent_segment_acc")},
            "single_seed_mean": {k: float(np.mean([s[k] for s in single])) for k in ("window_acc", "segment_acc")},
        }
    weights = {m: per_member[m]["seed_averaged"]["window_acc"] for m in members}
    rows = []
    for cand in candidates(members):
        lp = mixture([val[m][0] for m in cand], [weights[m] for m in cand])
        met = full_metrics(lp, val[cand[0]][1], val[cand[0]][2])
        rows.append({"members": cand, "val": {k: met[k] for k in ("window_acc", "segment_acc", "group_segment_acc", "adjacent_segment_acc", "segment_macro_f1")}})
    rows.sort(key=lambda r: (r["val"]["segment_acc"], r["val"]["window_acc"]), reverse=True)
    chosen = rows[0]
    v1 = json.loads((RESULTS_DIR / "ensemble.json").read_text())["summary"]["val_weighted_average"]
    bar = {"segment_acc": v1["val_segment_acc"][0] / 100 + 0.01, "window_acc": v1["val_window_acc"][0] / 100}
    beats = chosen["val"]["segment_acc"] >= bar["segment_acc"] - 1e-9 and chosen["val"]["window_acc"] >= bar["window_acc"] - 1e-9
    frozen = {
        "rule": "highest validation recording accuracy, window accuracy as tie-break (decision V7); adopt only if it clears the baseline-v1 bar (V8)",
        "members": chosen["members"],
        "temperatures": {m: temps[m] for m in chosen["members"]},
        "weights": {m: weights[m] for m in chosen["members"]},
        "val": chosen["val"],
        "baseline_v1_val": {"segment_acc": v1["val_segment_acc"][0] / 100, "window_acc": v1["val_window_acc"][0] / 100},
        "bar": bar,
        "beats_baseline_v1_on_validation": bool(beats),
        "refit": refit_plan(chosen["members"]),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "selection.json").write_text(json.dumps({"members": per_member, "candidates": rows}, indent=2))
    FROZEN.write_text(json.dumps(frozen, indent=2))
    write_queue(frozen)
    print(json.dumps(per_member, indent=1))
    for r in rows[:10]:
        print(r["members"], {k: round(100 * v, 1) for k, v in r["val"].items()})
    print("chosen", chosen["members"], "beats v1 on validation:", beats)


TORCH_FLAGS = ["data", "lr", "weight_decay", "dropout", "label_smoothing", "crops_per_segment", "batch_size", "epochs", "jitter", "scale", "time_warp", "mixup", "nperseg", "task"]


def torch_command(arch, run, out_run, seed, stop_epoch):
    args = run_json(run)["args"]
    parts = [arch, out_run]
    for k in TORCH_FLAGS:
        if k in args:
            parts += [f"--{k.replace('_', '-')}", str(args[k])]
    if args.get("spectral"):
        parts.append("--spectral")
    parts += ["--seed", str(seed), "--stop-epoch", str(stop_epoch), "--train-on-val", "--eval-test"]
    return " ".join(parts)


def refit_plan(members):
    plan = {}
    for m in members:
        spec = MEMBERS[m]
        if spec["kind"] == "torch":
            epochs = [run_json(r)["best_epoch"] for r in spec["runs"]]
            stop = int(np.median(epochs))
            plan[m] = {"stop_epoch": stop, "best_epochs_setups_1_6": epochs, "runs": [f"v2/refit/{m}_s{s}" for s in SEEDS], "commands": [torch_command(spec["arch"], r, f"v2/refit/{m}_s{s}", s, stop) for r, s in zip(spec["runs"], SEEDS)]}
        elif spec["kind"] == "minirocket":
            cmds, runs = [], []
            for r, s in zip(spec["runs"], SEEDS):
                j = run_json(r)
                runs.append(f"v2/refit/{m}_s{s}")
                cmds.append(f"minirocket {runs[-1]} --data {j['data']} --alpha-mode fixed --alpha {j['ridge_alpha']} --train-on-val --eval-test --seed {s}")
            plan[m] = {"alphas": [run_json(r)["ridge_alpha"] for r in spec["runs"]], "runs": runs, "commands": cmds}
        else:
            plan[m] = {"runs": [f"v2/refit/{m}"], "commands": [f"python -m src.train.spectral_classifiers --kind {spec['arch']} --run-name v2/refit/{m} --train-on-val --eval-test"]}
    return plan


def write_queue(frozen):
    lines = [c for m in frozen["members"] for c in frozen["refit"][m]["commands"] if not c.startswith("python")]
    (RESULTS_DIR.parents[1] / "scripts" / "v2_refit.txt").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def ensure_test_preds(member, run):
    if load_preds(run, "test") is not None:
        return
    spec = MEMBERS[member]
    path = MODELS_DIR / run / "preds.npz"
    with np.load(path) as f:
        preds = {k: f[k] for k in f.files}
    if spec["kind"] == "psd":
        from src.features.psd import log_psd
        from src.preprocessing.pipeline import load_processed

        with open(MODELS_DIR / run / "model.pkl", "rb") as f:
            obj = pickle.load(f)
        cfg = obj["config"]
        data = load_processed({"ch22": "z24_ch22_w2000_s1000", "ch22-26": "z24_ch22-26_w2000_s1000"}[cfg["channels"]])
        X = log_psd(data["test_X"], cfg["nperseg"], cfg["relative"])[0]
        s = log_softmax(np.log(np.clip(obj["model"].predict_proba(X), 1e-12, None)), axis=1)
    else:
        import torch

        from src.models.inceptiontime import InceptionTime
        from src.models.spectral import SpectralFusion
        from src.models.wavenet import WaveNetClassifier
        from src.preprocessing.pipeline import load_processed
        from src.train.torch_trainer import predict

        state = torch.load(MODELS_DIR / run / "best.pt", map_location="cpu", weights_only=False)
        a = state["args"]
        builder = WaveNetClassifier if spec["arch"] == "wavenet" else InceptionTime
        kwargs = {"in_channels": state["in_channels"], "num_classes": state["n_classes"], "dropout": a.get("dropout", 0.1)}
        model = builder(**kwargs)
        if a.get("spectral"):
            model = SpectralFusion(model, state["in_channels"], state["n_classes"], a["nperseg"])
        model.load_state_dict(state["model_state"])
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        model.to(device)
        data = load_processed(a["data"])
        s = predict(model, data["test_X"], device)
    preds["test_logp"] = s.astype(np.float32)
    preds["test_window_segment_id"] = data["test_window_segment_id"]
    preds["test_y"] = data["test_y"]
    np.savez_compressed(path, **preds)


def evaluate_members(frozen, split, stage):
    logps = []
    for m in frozen["members"]:
        runs = frozen["refit"][m]["runs"] if stage == "refit" else MEMBERS[m]["runs"]
        for r in runs:
            ensure_test_preds(m, r)
        lp, y, seg = member_split(m, split, frozen["temperatures"][m], runs)
        logps.append(lp)
        yield m, lp, y, seg
    return


def final():
    frozen = json.loads(FROZEN.read_text())
    out = {"frozen": frozen, "test": {}}
    for stage in ("refit", "setups_1_6"):
        parts = list(evaluate_members(frozen, "test", stage))
        y, seg = parts[0][2], parts[0][3]
        members = {m: full_metrics(lp, y, seg) for m, lp, _, _ in parts}
        ens = full_metrics(mixture([p[1] for p in parts], [frozen["weights"][m] for m in frozen["members"]]), y, seg)
        out["test"][stage] = {"ensemble": ens, "members": members}
        np.savez_compressed(MODELS_DIR / "v2" / f"ensemble_test_{stage}.npz", logp=mixture([p[1] for p in parts], [frozen["weights"][m] for m in frozen["members"]]).astype(np.float32), window_segment_id=seg, y=y)
    (OUT / "final_test.json").write_text(json.dumps(out, indent=2))
    for stage, r in out["test"].items():
        print(stage, {k: round(100 * r["ensemble"][k], 1) for k in ("window_acc", "segment_acc", "group_segment_acc", "adjacent_segment_acc")})


def baseline_v1():
    res = {}
    for split in ("val", "test"):
        per_seed = []
        for s in SEEDS:
            with np.load(MODELS_DIR / "final" / f"ensemble_preds_s{s}.npz") as f:
                per_seed.append(full_metrics(f[f"{split}_val_weighted_average"].astype(np.float64), f[f"{split}_y"], f[f"{split}_window_segment_id"]))
        res[split] = {k: [float(np.mean([p[k] for p in per_seed])), float(np.std([p[k] for p in per_seed]))] for k in per_seed[0] if not isinstance(per_seed[0][k], list)}
        res[split]["recall_segment_seed42"] = per_seed[0]["recall_segment"]
        res[split]["confusion_segment_seed42"] = per_seed[0]["confusion_segment"]
    return res


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["select", "final", "baseline"])
    args = parser.parse_args()
    if args.command == "select":
        select()
    elif args.command == "final":
        final()
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / "baseline_v1_metrics.json").write_text(json.dumps(baseline_v1(), indent=2))
        print(json.dumps({k: {m: v for m, v in d.items() if not isinstance(v[0] if isinstance(v, list) else v, list)} for k, d in baseline_v1().items()}, indent=1)[:2000])


if __name__ == "__main__":
    main()
