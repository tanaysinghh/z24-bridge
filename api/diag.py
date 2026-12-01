import os
import resource
import sys
import time
from pathlib import Path

from fastapi import APIRouter

BOOT = time.time()
router = APIRouter()


def tree_size(path):
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                pass
    return total


@router.get("/api/_diag")
def diag():
    task = Path(__file__).resolve().parent
    paths = sorted({p for p in sys.path if p and Path(p).is_dir()})
    sizes = {p: round(tree_size(p) / 1e6, 1) for p in paths}
    return {
        "max_rss_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1),
        "process_age_s": round(time.time() - BOOT, 1),
        "task_dir": str(task),
        "task_mb": round(tree_size(task) / 1e6, 1),
        "sys_path_mb": sizes,
        "python": sys.version,
        "cpus": os.cpu_count(),
    }
