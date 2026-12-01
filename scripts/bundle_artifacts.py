import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "deploy" / "artifacts"
TARGET = ROOT / "api" / "artifacts"

if TARGET.exists():
    shutil.rmtree(TARGET)
shutil.copytree(SOURCE, TARGET)
total = sum(f.stat().st_size for f in TARGET.iterdir())
print(f"Bundled {len(list(TARGET.iterdir()))} artifact files, {total / 1e6:.1f} MB, into {TARGET}")
