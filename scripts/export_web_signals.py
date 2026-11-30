import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / "deploy" / "artifacts"
OUT = ROOT / "web" / "public" / "samples" / "signals"
PLOT_POINTS = 1500


def main():
    index = json.loads((ARTIFACTS / "samples.json").read_text(encoding="utf-8"))
    manifest = json.loads((ARTIFACTS / "manifest.json").read_text(encoding="utf-8"))
    fs = float(manifest["preprocessing"]["fs"])
    with np.load(ARTIFACTS / "samples.npz") as f:
        X = f["X"]
    n = X.shape[-1]
    step = max(1, int(math.ceil(n / PLOT_POINTS)))
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.bin"):
        old.unlink()
    ids = []
    for s in index["samples"]:
        x = X[s["row"]][:, ::step].astype("<f4")
        (OUT / f"{s['id']}.bin").write_bytes(x.tobytes(order="C"))
        ids.append(s["id"])
    meta = {
        "channels": index["channels"],
        "fs": fs,
        "step": step,
        "points": int(math.ceil(n / step)),
        "dtype": "float32-le",
        "layout": "channels x points",
        "note": "Band-passed reference channels of the built-in test recordings, decimated for display with the same step the API uses for its plotted signal.",
        "source": "deploy/artifacts/samples.npz",
        "ids": ids,
    }
    (OUT / "index.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"wrote {len(ids)} signals, {meta['points']} points x {len(index['channels'])} channels, step {step}")


if __name__ == "__main__":
    main()
