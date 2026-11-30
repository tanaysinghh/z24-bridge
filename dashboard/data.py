import json
import re
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
RESULTS = DOCS / "results"

MODELS = [
    ("wavenet", "WaveNet"),
    ("minirocket", "MiniRocket"),
    ("inceptiontime", "InceptionTime"),
]
SEEDS = {"": 42, "_seed1": 1, "_seed2": 2}
SPLITS = [("train", "Train", "setups 1–6"), ("val", "Validation", "setup 7"), ("test", "Test", "setups 8–9")]

DATASET_FACTS = [
    ("1963", "Built", "Koppigen–Utzenstorf, Switzerland"),
    ("58 m", "Length", "Spans 14 + 30 + 14 m"),
    ("17", "Damage scenarios", "Progressive damage tests, 1998"),
    ("27", "Accelerometers", "Per setup"),
    ("9", "Sensor setups", "Per scenario"),
    ("1,530", "Recordings", "17 × 9 × 10"),
    ("100 Hz", "Sampling rate", "Verified from modal peaks"),
    ("60 s", "Per recording", "6,000 samples"),
]

SHORT_NAMES = [
    "Reference 1",
    "Settlement system",
    "Pier −20 mm",
    "Pier −40 mm",
    "Pier −80 mm",
    "Pier −95 mm",
    "Foundation tilt",
    "Reference 2",
    "Spalling 12 m²",
    "Spalling 24 m²",
    "Landslide",
    "Concrete hinge failure",
    "2 anchor heads failed",
    "4 anchor heads failed",
    "2 tendons ruptured",
    "4 tendons ruptured",
    "6 tendons ruptured",
]


def load_json(name):
    return json.loads((RESULTS / f"{name}.json").read_text(encoding="utf-8"))


def scenario_names():
    text = (DOCS / "dataset.md").read_text(encoding="utf-8")
    section = text.split("## 3. Classes", 1)[1].split("##", 1)[0]
    rows = re.findall(r"^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*$", section, flags=re.M)
    return [name for _, name in sorted(rows, key=lambda r: int(r[0]))]


def model_summary():
    out = []
    for key, name in MODELS:
        runs = [load_json(f"{key}{suffix}") for suffix in SEEDS]
        primary = runs[0]

        def stat(split, metric):
            v = np.array([r["results"][split][metric] for r in runs]) * 100
            return float(v.mean()), float(v.std())

        out.append(
            {
                "key": key,
                "name": name,
                "params": primary["parameters"],
                "n_features": primary.get("n_features"),
                "seeds": len(runs),
                "test_window": stat("test", "window_acc"),
                "test_segment": stat("test", "segment_acc"),
                "val_window": stat("val", "window_acc"),
                "val_segment": stat("val", "segment_acc"),
                "train_minutes": primary["train_seconds"] / 60,
                "device": primary["device"],
                "recall": np.array(primary["results"]["test"]["confusion_segment"], dtype=float),
            }
        )
    for m in out:
        cm = m["recall"]
        m["recall"] = cm.diagonal() / cm.sum(axis=1) * 100
    return out


def split_counts():
    primary = load_json("wavenet")["results"]
    return {
        split: np.array(primary[split]["confusion_segment"]).sum(axis=1).astype(int) for split, _, _ in SPLITS
    }


def chance_level(n_classes=17):
    return 100 / n_classes


WEB_APP_URL = "https://vibradiagnose.vercel.app"
API_DOCS_URL = "https://vibradiagnose-api.onrender.com/docs"
REPO_URL = "https://github.com/tanaysinghh/z24-bridge"
ARCH_NAMES = {"wavenet": "WaveNet", "inceptiontime": "InceptionTime", "minirocket": "MiniRocket"}
METHOD_NAMES = {
    "wavenet": "WaveNet",
    "inceptiontime": "InceptionTime",
    "minirocket": "MiniRocket",
    "simple_average": "Simple average",
    "val_weighted_average": "Validation-weighted average",
    "stacking": "Stacking (logistic regression)",
}
HIER_NAMES = {
    "stage1_dedicated": "Stage 1, dedicated group classifier",
    "stage1_from_flat_ensemble": "Stage 1, group implied by the flat ensemble",
    "end_to_end_hard": "Hierarchical end to end (hard routing)",
    "end_to_end_soft": "Hierarchical end to end (soft routing)",
    "end_to_end_hard_flat_stage1": "Flat-ensemble Stage 1 + specialists",
    "flat_ensemble": "Flat ensemble, 17 classes",
}


def result_exists(name):
    return (RESULTS / f"{name}.json").exists()


def final_models():
    return load_json("final_models") if result_exists("final_models") else None


def ensemble():
    return load_json("ensemble") if result_exists("ensemble") else None


def hierarchical():
    return load_json("hierarchical") if result_exists("hierarchical") else None


def rul_results():
    return load_json("rul") if result_exists("rul") else None


def experiments_table():
    path = RESULTS / "experiments_tables.md"
    return path.read_text(encoding="utf-8") if path.exists() else ""


def taxonomy():
    import sys

    sys.path.insert(0, str(ROOT))
    from src.taxonomy import CLASS_TO_GROUP, DSI, GROUP_MEMBERS, GROUP_NAMES, TIERS

    return {"groups": GROUP_NAMES, "members": GROUP_MEMBERS, "class_to_group": CLASS_TO_GROUP, "dsi": DSI, "tiers": TIERS}


def v2_comparison():
    path = RESULTS / "v2" / "comparison.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
