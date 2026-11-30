import argparse
import itertools
import json
import pickle
import warnings

import numpy as np
from scipy.special import log_softmax
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src.features.psd import log_psd
from src.preprocessing.pipeline import load_processed
from src.train.common import MODELS_DIR, RESULTS_DIR, Timer, evaluate_scores, segment_lookup

DATASETS = {"ch22": "z24_ch22_w2000_s1000", "ch22-26": "z24_ch22-26_w2000_s1000"}
LR_GRID = {"C": [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0]}
HGB_GRID = {"learning_rate": [0.05, 0.1], "max_leaf_nodes": [15, 31], "l2_regularization": [0.0, 1.0], "max_iter": [100, 200, 400]}


def build(kind, params, seed):
    if kind == "lr":
        return make_pipeline(StandardScaler(), LogisticRegression(C=params["C"], max_iter=4000))
    return HistGradientBoostingClassifier(
        learning_rate=params["learning_rate"],
        max_leaf_nodes=params["max_leaf_nodes"],
        l2_regularization=params["l2_regularization"],
        max_iter=params["max_iter"],
        early_stopping=False,
        random_state=seed,
    )


def grid(kind):
    g = LR_GRID if kind == "lr" else HGB_GRID
    keys = list(g)
    return [dict(zip(keys, v)) for v in itertools.product(*(g[k] for k in keys))]


def features(data, split, nperseg, relative):
    return log_psd(data[f"{split}_X"], nperseg, relative)[0]


def scores_of(model, X):
    return log_softmax(np.log(np.clip(model.predict_proba(X), 1e-12, None)), axis=1)


def evaluate_val(data, scores):
    return evaluate_scores(scores, data["val_y"], data["val_window_segment_id"], segment_lookup(data, "val"))


def fit_key(channels, nperseg, relative, params):
    return json.dumps([channels, nperseg, relative, {k: v for k, v in sorted(params.items()) if k != "max_iter"}])


def screen_rows(kind, get_data, channels, nperseg, relative, param_list, rows):
    done = {fit_key(r["channels"], r["nperseg"], r["relative"], r["params"]) for r in rows}
    param_list = [p for p in param_list if fit_key(channels, nperseg, relative, p) not in done]
    if not param_list:
        return
    data = get_data()
    Xtr, Xva = features(data, "train", nperseg, relative), features(data, "val", nperseg, relative)
    for params in param_list:
        with Timer() as t:
            model = build(kind, params, 42).fit(Xtr, data["train_y"])
        stages = [(params, scores_of(model, Xva))]
        if kind == "hgb":
            stages = []
            for i, proba in enumerate(model.staged_predict_proba(Xva), start=1):
                if i in HGB_GRID["max_iter"]:
                    stages.append(({**params, "max_iter": i}, log_softmax(np.log(np.clip(proba, 1e-12, None)), axis=1)))
        for p, s in stages:
            r = evaluate_val(data, s)
            row = {"kind": kind, "channels": channels, "nperseg": nperseg, "relative": relative, "params": p, "val_window_acc": r["window_acc"], "val_segment_acc": r["segment_acc"], "seconds": t.elapsed}
            rows.append(row)
            print(json.dumps(row), flush=True)


def screen(kind, resume_log=None):
    rows = [json.loads(l) for l in open(resume_log, encoding="utf-8") if l.startswith("{")] if resume_log else []
    cache = {}

    def loader(channels):
        return lambda: cache.setdefault(channels, load_processed(DATASETS[channels]))

    feature_grid = list(itertools.product(DATASETS, (256, 512, 1024), (True, False)))
    if kind == "lr":
        for channels, nperseg, relative in feature_grid:
            screen_rows(kind, loader(channels), channels, nperseg, relative, grid(kind), rows)
    else:
        default = {"learning_rate": 0.1, "max_leaf_nodes": 31, "l2_regularization": 0.0, "max_iter": max(HGB_GRID["max_iter"])}
        for channels, nperseg, relative in feature_grid:
            screen_rows(kind, loader(channels), channels, nperseg, relative, [default], rows)
        f = max(rows, key=lambda r: (r["val_window_acc"], r["val_segment_acc"]))
        params = [{**p, "max_iter": max(HGB_GRID["max_iter"])} for p in grid(kind) if p["max_iter"] == max(HGB_GRID["max_iter"])]
        params = [p for p in params if p != default]
        screen_rows(kind, loader(f["channels"]), f["channels"], f["nperseg"], f["relative"], params, rows)
    best = max(rows, key=lambda r: (r["val_window_acc"], r["val_segment_acc"]))
    out = RESULTS_DIR / "v2" / f"psd_{kind}_screen.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"selection": "highest validation window accuracy, recording accuracy as tie-break", "best": best, "rows": rows}, indent=2))
    return best


def fit_final(kind, config, run_name, train_on_val, eval_test, seed):
    data = load_processed(DATASETS[config["channels"]])
    Xtr, ytr = features(data, "train", config["nperseg"], config["relative"]), data["train_y"]
    if train_on_val:
        Xtr = np.concatenate([Xtr, features(data, "val", config["nperseg"], config["relative"])])
        ytr = np.concatenate([ytr, data["val_y"]])
    model = build(kind, config["params"], seed).fit(Xtr, ytr)
    out_dir = MODELS_DIR / run_name
    out_dir.mkdir(parents=True, exist_ok=True)
    with open(out_dir / "model.pkl", "wb") as f:
        pickle.dump({"model": model, "config": config}, f)
    preds, results = {}, {}
    splits = ["val"] + (["test"] if eval_test else [])
    for split in splits:
        s = scores_of(model, features(data, split, config["nperseg"], config["relative"]))
        results[split] = evaluate_scores(s, data[f"{split}_y"], data[f"{split}_window_segment_id"], segment_lookup(data, split))
        preds[f"{split}_logp"] = s.astype(np.float32)
        preds[f"{split}_window_segment_id"] = data[f"{split}_window_segment_id"]
        preds[f"{split}_y"] = data[f"{split}_y"]
    np.savez_compressed(out_dir / "preds.npz", **preds)
    payload = {"model": f"psd_{kind}", "config": config, "train_setups": [1, 2, 3, 4, 5, 6] + ([7] if train_on_val else []), "seed": seed, "results": results}
    path = RESULTS_DIR / f"{run_name}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2))
    for split, r in results.items():
        print(f"{split}: window_acc={r['window_acc']:.4f} segment_acc={r['segment_acc']:.4f}")


def main():
    warnings.filterwarnings("ignore")
    parser = argparse.ArgumentParser()
    parser.add_argument("--kind", choices=["lr", "hgb"], required=True)
    parser.add_argument("--screen", action="store_true")
    parser.add_argument("--run-name")
    parser.add_argument("--train-on-val", action="store_true")
    parser.add_argument("--eval-test", action="store_true")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--resume-log", default=None)
    args = parser.parse_args()
    if args.screen:
        print("best", json.dumps(screen(args.kind, args.resume_log)))
        return
    config = json.loads((RESULTS_DIR / "v2" / f"psd_{args.kind}_screen.json").read_text())["best"]
    fit_final(args.kind, config, args.run_name, args.train_on_val, args.eval_test, args.seed)


if __name__ == "__main__":
    main()
