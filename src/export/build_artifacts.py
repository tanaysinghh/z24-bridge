import hashlib
import json
import pickle
import re
import shutil
import sys
import warnings
from datetime import date
from pathlib import Path

import numpy as np
import torch

from src.models.inceptiontime import InceptionTime
from src.models.wavenet import WaveNetClassifier
from src.preprocessing.pipeline import PreprocessConfig, load_processed
from src.taxonomy import CLASS_NAMES, CLASS_TO_GROUP, GROUP_MEMBERS, GROUP_NAMES
from src.train.common import MODELS_DIR, RESULTS_DIR

ROOT = Path(__file__).resolve().parents[2]
API = ROOT / "api"
ART = ROOT / "deploy" / "artifacts"
WEB_SAMPLES = ROOT / "web" / "public" / "samples"
SHARED = {"taxonomy.py": ROOT / "src" / "taxonomy.py", "rul.py": ROOT / "src" / "rul.py", "minirocket_numpy.py": ROOT / "src" / "inference" / "minirocket_numpy.py"}
NAMES = {"wavenet": "WaveNet", "inceptiontime": "InceptionTime", "minirocket": "MiniRocket"}
BUILDERS = {"wavenet": WaveNetClassifier, "inceptiontime": InceptionTime}
SAMPLE_CHANNELS = [22, 23, 24, 25, 26]
UPLOAD_EXAMPLES = [0, 4, 11, 16]


def sync_shared():
    for name, src in SHARED.items():
        text = src.read_text(encoding="utf-8")
        text = re.sub(r"\bfrom src\.", "from vibra.", text)
        (API / "vibra" / name).write_text(text, encoding="utf-8")


def data_channels(data_name):
    tag = data_name.split("_")[1][2:]
    if "-" in tag:
        a, b = tag.split("-")
        return list(range(int(a), int(b) + 1))
    return [int(c) for c in tag.split("_")]


def export_torch(run, arch, out_name):
    state = torch.load(MODELS_DIR / run / "best.pt", map_location="cpu", weights_only=False)
    args = state["args"]
    kwargs = {"in_channels": state["in_channels"], "num_classes": state["n_classes"]}
    if arch == "wavenet":
        kwargs["dropout"] = args.get("dropout", 0.1)
    model = BUILDERS[arch](**kwargs)
    model.load_state_dict(state["model_state"])
    model.eval()
    path = ART / out_name
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        torch.onnx.export(
            model,
            torch.zeros(1, state["in_channels"], 2000),
            str(path),
            input_names=["x"],
            output_names=["logits"],
            dynamic_axes={"x": {0: "n"}, "logits": {0: "n"}},
            opset_version=17,
            dynamo=False,
        )
    return {"file": out_name, "type": "onnx", "channels": data_channels(args["data"]), "n_classes": state["n_classes"], "source_run": run}


def export_minirocket(run, out_name):
    with open(MODELS_DIR / run / "model.pkl", "rb") as f:
        clf = pickle.load(f)
    params = clf.transform.parameters
    extra = {}
    if len(params) == 5:
        ncpc, chan_idx, dilations, nfpd, biases = params
        extra = {"num_channels_per_combination": np.asarray(ncpc, dtype=np.int64), "channel_indices": np.asarray(chan_idx, dtype=np.int64)}
    else:
        dilations, nfpd, biases = params
    np.savez_compressed(
        ART / out_name,
        **extra,
        dilations=np.asarray(dilations, dtype=np.int64),
        num_features_per_dilation=np.asarray(nfpd, dtype=np.int64),
        biases=np.asarray(biases, dtype=np.float32),
        scaler_mean=clf.scaler.mean_.astype(np.float32),
        scaler_scale=clf.scaler.scale_.astype(np.float32),
        coef=clf.ridge.coef_.astype(np.float32),
        intercept=clf.ridge.intercept_.astype(np.float32),
    )
    payload = json.loads((RESULTS_DIR / f"{run}.json").read_text())
    return {"file": out_name, "type": "minirocket", "channels": data_channels(payload["data"]), "n_classes": 17, "source_run": run}


def build_samples():
    data = load_processed("z24_ch22-26_w2000_s1000")
    seg_ids = data["test_segment_id"]
    with np.load(MODELS_DIR / "v2" / "ensemble_test_refit.npz") as f:
        ens_logp, ens_seg = f["logp"], f["window_segment_id"]
    rows, index = [], []
    for c in range(17):
        for setup in (8, 9):
            sid = c * 90 + (setup - 1) * 10
            row = int(np.flatnonzero(seg_ids == sid)[0])
            mean_logp = ens_logp[ens_seg == sid].mean(axis=0)
            p = np.exp(mean_logp - mean_logp.max())
            p /= p.sum()
            rows.append(data["test_segments"][row])
            index.append(
                {
                    "id": f"c{c:02d}-s{setup}",
                    "row": len(rows) - 1,
                    "label": c,
                    "scenario": CLASS_NAMES[c],
                    "group": CLASS_TO_GROUP[c],
                    "setup": setup,
                    "segment_id": sid,
                    "duration_s": 60.0,
                    "expected": {"label": int(p.argmax()), "scenario": CLASS_NAMES[int(p.argmax())], "probability": float(p.max())},
                }
            )
    np.savez_compressed(ART / "samples.npz", X=np.stack(rows).astype(np.float32))
    return {
        "channels": SAMPLE_CHANNELS,
        "note": "Test-set recordings (setups 8-9, first 60 s segment of each). Signals are band-passed exactly as in the evaluation pipeline. 'expected' is the v2 evaluation pipeline's recording-level ensemble prediction for the same recording (refit models, seeds averaged).",
        "samples": index,
    }


def build_upload_examples():
    raw = np.load(ROOT / "data" / "z24" / "inputs.npy", mmap_mode="r")
    if WEB_SAMPLES.exists():
        shutil.rmtree(WEB_SAMPLES)
    WEB_SAMPLES.mkdir(parents=True)
    out = []
    for c in UPLOAD_EXAMPLES:
        sid = c * 90 + (8 - 1) * 10 + 3
        x = np.asarray(raw[sid, SAMPLE_CHANNELS, :], dtype=np.float32)
        stem = f"z24_test_setup8_scenario{c:02d}"
        t = np.arange(x.shape[1]) / 100.0
        lines = ["time_s," + ",".join(f"ch{ch}" for ch in SAMPLE_CHANNELS)] + [f"{ti:.2f}," + ",".join(f"{v:.6g}" for v in row) for ti, row in zip(t, x.T)]
        (WEB_SAMPLES / f"{stem}_ch22-26.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
        np.save(WEB_SAMPLES / f"{stem}_ch22-26.npy", x)
        out.append({"label": c, "scenario": CLASS_NAMES[c], "csv": f"samples/{stem}_ch22-26.csv", "npy": f"samples/{stem}_ch22-26.npy", "segment_id": sid})
    (WEB_SAMPLES / "index.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    return out


def metrics_bundle():
    return json.loads((RESULTS_DIR / "v2" / "metrics_bundle.json").read_text())


def seed_files(member, spec, runs):
    files = []
    for run, seed in zip(runs, (42, 1, 2)):
        if spec["kind"] == "minirocket":
            files.append(export_minirocket(run, f"{member}_s{seed}.npz"))
        else:
            files.append(export_torch(run, spec["arch"], f"{member}_s{seed}.onnx"))
    return {"name": NAMES[spec["arch"]], "type": files[0]["type"], "channels": files[0]["channels"], "files": [f["file"] for f in files], "source_runs": runs}


def main():
    from src.ensemble.v2 import MEMBERS

    sync_shared()
    if ART.exists():
        shutil.rmtree(ART)
    ART.mkdir(parents=True)
    frozen = json.loads((RESULTS_DIR / "v2" / "frozen_config.json").read_text())
    hier = json.loads((RESULTS_DIR / "v2" / "hier_frozen.json").read_text())
    if hier["stage1"] != "wavenet" or hier["stage2"] != "wavenet":
        raise ValueError("the deployed hierarchy expects WaveNet stages")
    models = {}
    for m in frozen["members"]:
        models[m] = seed_files(m, MEMBERS[m], frozen["refit"][m]["runs"])
        models[m]["temperature"] = frozen["temperatures"][m]
    wn = {"kind": "torch", "arch": "wavenet"}
    stage1 = seed_files("hier_stage1", wn, [f"v2/hier_refit/wavenet_group_s{s}" for s in (42, 1, 2)])
    specialists = {}
    for g in GROUP_NAMES:
        specialists[g] = seed_files(f"hier_{g.lower()}", wn, [f"v2/hier_refit/wavenet_{g}_s{s}" for s in (42, 1, 2)])
        specialists[g]["members"] = GROUP_MEMBERS[g]
    sample_index = build_samples()
    (ART / "samples.json").write_text(json.dumps(sample_index, indent=2), encoding="utf-8")
    uploads = build_upload_examples()
    cfg = PreprocessConfig()
    manifest = {
        "version": "accuracy-v2 " + date.today().isoformat(),
        "preprocessing": {"fs": cfg.fs, "band": [cfg.band_low, cfg.band_high], "filter_order": cfg.filter_order, "window": cfg.window, "stride": cfg.stride},
        "models": models,
        "ensemble": {
            "method": "seed_averaged_val_weighted",
            "label": "Seed-averaged validation-weighted ensemble",
            "order": frozen["members"],
            "weights": frozen["weights"],
        },
        "hierarchy": {"stage1": stage1, "specialists": specialists},
        "fallback": {
            "model": "inceptiontime",
            "channels": [22],
            "label": "Single-sensor mode: seed-averaged InceptionTime (channel 22)",
            "note": "Only channel 22 was found, so the reduced single-sensor mode was used: the ensemble's channel-22 InceptionTime alone, without WaveNet, MiniRocket or the hierarchical classifier. Upload channels 22-26 for the full model.",
        },
        "samples": {"file": "samples.npz", "index": "samples.json"},
        "upload_examples": uploads,
    }
    (ART / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (ART / "metrics.json").write_text(json.dumps(metrics_bundle(), indent=2), encoding="utf-8")
    sizes = {p.name: p.stat().st_size for p in ART.iterdir()}
    digest = hashlib.sha256(b"".join((ART / n).read_bytes() for n in sorted(sizes))).hexdigest()[:12]
    print(json.dumps({"n_files": len(sizes), "total_mb": round(sum(sizes.values()) / 1e6, 2), "digest": digest}, indent=2))


if __name__ == "__main__":
    sys.exit(main())
