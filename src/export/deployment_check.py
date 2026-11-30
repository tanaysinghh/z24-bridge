import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "api"))

from vibra.engine import Engine
from vibra.taxonomy import CLASS_TO_GROUP
from src.train.common import RESULTS_DIR

CHANNELS = [22, 23, 24, 25, 26]


def main():
    engine = Engine()
    samples = engine.sample_index["samples"]
    sample_rows = []
    for s in samples:
        r = engine.predict_sample(s["id"])
        sample_rows.append(
            {
                "id": s["id"],
                "label": s["label"],
                "expected_label": s["expected"]["label"],
                "app_label": r["prediction"]["label"],
                "expected_probability": s["expected"]["probability"],
                "app_probability": r["prediction"]["probability"],
            }
        )
    match = np.mean([r["expected_label"] == r["app_label"] for r in sample_rows])
    max_dp = max(abs(r["expected_probability"] - r["app_probability"]) for r in sample_rows)

    raw = np.load(ROOT / "data" / "z24" / "inputs.npy", mmap_mode="r")
    seg_ids = [c * 90 + (setup - 1) * 10 + k for c in range(17) for setup in (8, 9) for k in range(10)]
    correct, group_correct, times = 0, 0, []
    for sid in seg_ids:
        x = np.asarray(raw[sid, CHANNELS, :], dtype=np.float64)
        t0 = time.perf_counter()
        r = engine.predict(x, 100.0)
        times.append(time.perf_counter() - t0)
        label = sid // 90
        correct += r["prediction"]["label"] == label
        group_correct += r["hierarchy"]["group"]["name"] == CLASS_TO_GROUP[label]
    ens = json.loads((RESULTS_DIR / "ensemble.json").read_text())
    seed = str(engine.manifest["seed"])
    primary = ens["primary_method"]
    report = {
        "built_in_samples": {
            "n": len(sample_rows),
            "label_match_rate": float(match),
            "max_probability_difference": float(max_dp),
            "note": "Built-in samples are pre-filtered exactly as in evaluation; differences come only from fp32 ONNX vs bf16 PyTorch inference.",
            "rows": sample_rows,
        },
        "raw_upload_path": {
            "n_recordings": len(seg_ids),
            "accuracy": correct / len(seg_ids),
            "hierarchy_group_accuracy": group_correct / len(seg_ids),
            "evaluation_pipeline_accuracy_same_seed": ens["per_seed"][seed]["test"][primary]["segment_acc"],
            "median_inference_seconds_local_cpu": float(np.median(times)),
            "note": "Each raw 60 s test recording is band-passed on its own (as an upload would be), instead of as part of its 600 s setup record as in evaluation, so edge effects can change a few decisions.",
        },
    }
    (RESULTS_DIR / "deployment_check.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "rows"} for k, v in report.items()}, indent=2))


if __name__ == "__main__":
    main()
