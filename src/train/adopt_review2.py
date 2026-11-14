import json

import numpy as np
import torch

from src.models.inceptiontime import InceptionTime
from src.preprocessing.pipeline import load_processed
from src.train.common import MODELS_DIR, RESULTS_DIR
from src.train.torch_trainer import evaluate_subset, subset_split, task_spec

SOURCES = {42: "inceptiontime", 1: "inceptiontime_seed1", 2: "inceptiontime_seed2"}


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    data = load_processed("z24_ch22_w2000_s1000")
    classes, mapping, n_classes = task_spec("flat")
    splits = {s: subset_split(data, s, classes, mapping) for s in ("train", "val", "test")}
    for seed, src in SOURCES.items():
        state = torch.load(MODELS_DIR / src / "best.pt", map_location=device, weights_only=False)
        model = InceptionTime(in_channels=1, num_classes=17).to(device)
        model.load_state_dict(state["model_state"])
        results, preds = {}, {}
        for split, sub in splits.items():
            scores, results[split] = evaluate_subset(model, sub, device, n_classes)
            preds[f"{split}_logp"] = scores.astype(np.float32)
            preds[f"{split}_window_segment_id"] = sub["window_segment_id"]
            preds[f"{split}_y"] = sub["y"]
        original = json.loads((RESULTS_DIR / f"{src}.json").read_text())
        for split in results:
            for key in ("window_acc", "segment_acc"):
                if abs(results[split][key] - original["results"][split][key]) > 1e-9:
                    raise ValueError(f"{src} {split} {key} does not reproduce Review 2")
        out = MODELS_DIR / "final" / f"inceptiontime_s{seed}"
        out.mkdir(parents=True, exist_ok=True)
        args = {**state["args"], "dropout": 0.0, "eval_test": True, "task": "flat"}
        torch.save({**state, "args": args, "in_channels": 1, "n_classes": 17}, out / "best.pt")
        np.savez_compressed(out / "preds.npz", **preds)
        payload = {**original, "args": args, "in_channels": 1, "n_classes": 17, "task": "flat", "train_setups": [1, 2, 3, 4, 5, 6], "results": results, "adopted_from": f"models/{src} (Review 2)"}
        (RESULTS_DIR / "final" / f"inceptiontime_s{seed}.json").write_text(json.dumps(payload, indent=2))
        print(seed, {s: round(r["segment_acc"], 4) for s, r in results.items()}, "reproduces Review 2")


if __name__ == "__main__":
    main()
