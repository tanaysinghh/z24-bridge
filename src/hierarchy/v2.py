import argparse
import json
import pickle

import numpy as np
from scipy.special import log_softmax
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.ensemble.stack import metrics
from src.ensemble.v2 import SEEDS, run_json, torch_command
from src.features.psd import log_psd
from src.hierarchy.evaluate import hard_route, stage2_oracle
from src.preprocessing.pipeline import load_processed
from src.taxonomy import ADJACENT_SEVERITY, CLASS_TO_GROUP_INDEX, GROUP_MEMBERS, GROUP_NAMES, N_CLASSES
from src.train.common import MODELS_DIR, RESULTS_DIR

OUT = RESULTS_DIR / "v2"
FROZEN = OUT / "hier_frozen.json"
DATA = "z24_ch22-26_w2000_s1000"
TO_GROUP = np.array(CLASS_TO_GROUP_INDEX)
TASKS = ["group"] + GROUP_NAMES


def psd_config():
    return json.loads((OUT / "psd_lr_screen.json").read_text())["best"]


def wavenet_run(task, seed, refit):
    return f"v2/hier_refit/wavenet_{task}_s{seed}" if refit else f"hier/wavenet_{task}_s{seed}"


def wavenet_preds(split, refit):
    out = {}
    for task in TASKS:
        probs = []
        for s in SEEDS:
            with np.load(MODELS_DIR / wavenet_run(task, s, refit) / "preds.npz") as f:
                probs.append(np.exp(f[f"all_{split}_logp"].astype(np.float64)))
                seg, y = f[f"all_{split}_window_segment_id"], f[f"all_{split}_y"]
        out[task] = np.log(np.clip(np.mean(probs, axis=0), 1e-12, None))
    return out, seg, y


def psd_preds(split, refit):
    cfg = psd_config()
    data = load_processed(DATA)
    feats = {s: log_psd(data[f"{s}_X"], cfg["nperseg"], cfg["relative"])[0] for s in ("train", "val", split)}
    Xtr, ytr = feats["train"], data["train_y"]
    if refit:
        Xtr, ytr = np.concatenate([Xtr, feats["val"]]), np.concatenate([ytr, data["val_y"]])
    out, models = {}, {}
    for task in TASKS:
        if task == "group":
            keep, labels = np.ones(len(ytr), dtype=bool), TO_GROUP[ytr]
        else:
            members = np.array(GROUP_MEMBERS[task])
            keep = np.isin(ytr, members)
            labels = np.searchsorted(members, ytr)
        model = make_pipeline(StandardScaler(), LogisticRegression(C=cfg["params"]["C"], max_iter=4000)).fit(Xtr[keep], labels[keep])
        models[task] = model
        out[task] = log_softmax(np.log(np.clip(model.predict_proba(feats[split]), 1e-12, None)), axis=1)
    tag = "refit" if refit else "setups_1_6"
    path = MODELS_DIR / "v2" / f"hier_psd_lr_{tag}.pkl"
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as f:
        pickle.dump({"models": models, "config": cfg}, f)
    return out, data[f"{split}_window_segment_id"], data[f"{split}_y"]


def evaluate(stage1, stage2, y, seg):
    win_pred, seg_ids, seg_pred, _ = hard_route(stage1, stage2, seg)
    seg_y = np.array([y[seg == s][0] for s in seg_ids])
    cm = confusion_matrix(seg_y, seg_pred, labels=np.arange(N_CLASSES))
    s1 = metrics(stage1, TO_GROUP[y], seg, n_classes=len(GROUP_NAMES))
    return {
        "stage1": {k: s1[k] for k in ("window_acc", "segment_acc")},
        "stage2_oracle": stage2_oracle(stage2, y, seg),
        "end_to_end": {
            "window_acc": float((win_pred == y).mean()),
            "segment_acc": float((seg_pred == seg_y).mean()),
            "adjacent_window_acc": float(np.mean([p in ADJACENT_SEVERITY[t] for t, p in zip(y, win_pred)])),
            "adjacent_segment_acc": float(np.mean([p in ADJACENT_SEVERITY[t] for t, p in zip(seg_y, seg_pred)])),
            "recall_segment": (cm.diagonal() / np.maximum(cm.sum(1), 1)).tolist(),
            "confusion_segment": cm.tolist(),
        },
    }


def combine(sources, s1_name, s2_name):
    s1 = sources[s1_name][0]["group"]
    s2 = {g: sources[s2_name][0][g] for g in GROUP_NAMES}
    return s1, s2


def select():
    sources = {"wavenet": wavenet_preds("val", False), "psd_lr": psd_preds("val", False)}
    if not np.array_equal(sources["wavenet"][1], sources["psd_lr"][1]):
        raise ValueError("window order mismatch")
    y, seg = sources["wavenet"][2], sources["wavenet"][1]
    rows = []
    for s1_name in sources:
        for s2_name in sources:
            s1, s2 = combine(sources, s1_name, s2_name)
            rows.append({"stage1": s1_name, "stage2": s2_name, "val": evaluate(s1, s2, y, seg)})
    rows.sort(key=lambda r: (r["val"]["end_to_end"]["segment_acc"], r["val"]["end_to_end"]["window_acc"]), reverse=True)
    chosen = rows[0]
    plan = {}
    if "wavenet" in (chosen["stage1"], chosen["stage2"]):
        tasks = (["group"] if chosen["stage1"] == "wavenet" else []) + (GROUP_NAMES if chosen["stage2"] == "wavenet" else [])
        lines = []
        for task in tasks:
            runs = [wavenet_run(task, s, False) for s in SEEDS]
            stop = int(np.median([run_json(r)["best_epoch"] for r in runs]))
            plan[task] = stop
            lines += [torch_command("wavenet", r, wavenet_run(task, s, True), s, stop) for r, s in zip(runs, SEEDS)]
        (RESULTS_DIR.parents[1] / "scripts" / "v2_hier_refit.txt").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    frozen = {"rule": "highest validation end-to-end recording accuracy with hard routing (V13)", "stage1": chosen["stage1"], "stage2": chosen["stage2"], "wavenet_stop_epochs": plan, "psd_config": psd_config(), "val": chosen["val"]}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "hier_selection.json").write_text(json.dumps(rows, indent=2))
    FROZEN.write_text(json.dumps(frozen, indent=2))
    for r in rows:
        e, s = r["val"]["end_to_end"], r["val"]["stage1"]
        print(r["stage1"], r["stage2"], "stage1", round(100 * s["segment_acc"], 1), "e2e", round(100 * e["window_acc"], 1), round(100 * e["segment_acc"], 1))
    print("chosen", chosen["stage1"], chosen["stage2"])


def final():
    frozen = json.loads(FROZEN.read_text())
    out = {"frozen": frozen, "test": {}}
    for stage, refit in (("refit", True), ("setups_1_6", False)):
        sources = {}
        for name in {frozen["stage1"], frozen["stage2"]}:
            sources[name] = wavenet_preds("test", refit) if name == "wavenet" else psd_preds("test", refit)
        any_src = next(iter(sources.values()))
        s1, s2 = combine(sources, frozen["stage1"], frozen["stage2"])
        out["test"][stage] = evaluate(s1, s2, any_src[2], any_src[1])
    (OUT / "hier_final_test.json").write_text(json.dumps(out, indent=2))
    for stage, r in out["test"].items():
        print(stage, "stage1", round(100 * r["stage1"]["segment_acc"], 1), "e2e", round(100 * r["end_to_end"]["window_acc"], 1), round(100 * r["end_to_end"]["segment_acc"], 1))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["select", "final"])
    args = parser.parse_args()
    select() if args.command == "select" else final()


if __name__ == "__main__":
    main()
