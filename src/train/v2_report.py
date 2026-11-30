import json
from datetime import date

import numpy as np
from scipy.special import softmax
from scipy.stats import kendalltau, spearmanr

from src import rul
from src.ensemble.v2 import MEMBERS, member_split, mixture
from src.taxonomy import ADJACENT_SEVERITY, CLASS_NAMES, DSI, GROUP_MEMBERS, GROUP_NAMES, N_CLASSES, tier_for
from src.train.common import MODELS_DIR, RESULTS_DIR

ROOT = RESULTS_DIR.parents[1]
V2 = RESULTS_DIR / "v2"
KEYS = ["window_acc", "segment_acc", "group_window_acc", "group_segment_acc", "adjacent_window_acc", "adjacent_segment_acc", "segment_macro_f1"]
LABELS = {
    "window_acc": "17-class accuracy, per 20 s window",
    "segment_acc": "17-class accuracy, per 60 s recording",
    "group_window_acc": "Damage group (5 classes) from the flat ensemble, per window",
    "group_segment_acc": "Damage group (5 classes) from the flat ensemble, per recording",
    "adjacent_window_acc": "Relaxed: within adjacent severity, per window",
    "adjacent_segment_acc": "Relaxed: within adjacent severity, per recording",
    "segment_macro_f1": "Macro-F1, per recording",
}


def load(path):
    return json.loads(path.read_text())


def adjacent_from_confusion(cm):
    cm = np.asarray(cm)
    return float(sum(cm[t, p] for t in range(N_CLASSES) for p in ADJACENT_SEVERITY[t]) / cm.sum())


def dsi_metrics(window_logp, y, seg):
    seg_ids, inverse = np.unique(seg, return_inverse=True)
    summed = np.zeros((len(seg_ids), window_logp.shape[1]))
    np.add.at(summed, inverse, window_logp)
    counts = np.bincount(inverse)[:, None]
    probs = softmax(summed / counts, axis=1)
    seg_y = np.zeros(len(seg_ids), dtype=int)
    seg_y[inverse] = y
    true, pred = np.asarray(DSI)[seg_y], rul.expected_dsi(probs)
    tt, tp = np.array([tier_for(d) for d in true]), np.array([tier_for(d) for d in pred])
    return {
        "spearman_rho": float(spearmanr(pred, true)[0]),
        "kendall_tau": float(kendalltau(pred, true)[0]),
        "dsi_mae": float(np.abs(pred - true).mean()),
        "tier_accuracy": float((tt == tp).mean()),
        "tier_within_one": float((np.abs(tt - tp) <= 1).mean()),
    }


def v2_val_logp(frozen):
    parts = [member_split(m, "val", frozen["temperatures"][m]) for m in frozen["members"]]
    return mixture([p[0] for p in parts], [frozen["weights"][m] for m in frozen["members"]]), parts[0][1], parts[0][2]


def baseline_rul():
    r = load(RESULTS_DIR / "rul.json")["summary"]
    return {split: {k: r[f"{split}_{k}"] for k in ("spearman_rho", "kendall_tau", "dsi_mae", "tier_accuracy", "tier_within_one")} for split in ("val", "test")}


def build():
    frozen = load(V2 / "frozen_config.json")
    final = load(V2 / "final_test.json")
    sel = load(V2 / "selection.json")
    hier_frozen = load(V2 / "hier_frozen.json")
    hier_final = load(V2 / "hier_final_test.json")
    base = load(V2 / "baseline_v1_metrics.json")
    v1_hier = load(RESULTS_DIR / "hierarchical.json")

    val_logp, val_y, val_seg = v2_val_logp(frozen)
    with np.load(MODELS_DIR / "v2" / "ensemble_test_refit.npz") as f:
        test_logp, test_y, test_seg = f["logp"].astype(np.float64), f["y"], f["window_segment_id"]
    with np.load(MODELS_DIR / "v2" / "ensemble_test_setups_1_6.npz") as f:
        test16 = (f["logp"].astype(np.float64), f["y"], f["window_segment_id"])

    v1_h_adj = {}
    for split in ("val", "test"):
        v1_h_adj[split] = [adjacent_from_confusion(v1_hier["per_seed"][s][split]["end_to_end_hard"]["confusion_segment"]) for s in v1_hier["per_seed"]]

    report = {
        "generated": date.today().isoformat(),
        "protocol": "Train setups 1-6, validation setup 7, test setups 8-9. v2 choices made on setup 7 only (docs/decisions.md V1-V16). v2 primary test numbers come from models refitted on setups 1-7 with frozen hyperparameters; the same configuration trained on setups 1-6 is shown alongside. Test setups were evaluated once.",
        "baseline_v1": {
            "flat": base,
            "hierarchy": {
                "stage1_segment_acc": {sp: v1_hier["summary"]["stage1_dedicated"][f"{sp}_segment_acc"] for sp in ("val", "test")},
                "stage1_window_acc": {sp: v1_hier["summary"]["stage1_dedicated"][f"{sp}_window_acc"] for sp in ("val", "test")},
                "end_to_end_segment_acc": {sp: v1_hier["summary"]["end_to_end_hard"][f"{sp}_segment_acc"] for sp in ("val", "test")},
                "end_to_end_window_acc": {sp: v1_hier["summary"]["end_to_end_hard"][f"{sp}_window_acc"] for sp in ("val", "test")},
                "end_to_end_adjacent_segment_acc": {sp: [100 * float(np.mean(v)), 100 * float(np.std(v))] for sp, v in v1_h_adj.items()},
                "stage2": v1_hier["stage2_summary"],
            },
            "rul": baseline_rul(),
        },
        "v2": {
            "members": frozen["members"],
            "flat": {"val": frozen["val"], "test_refit": final["test"]["refit"]["ensemble"], "test_setups_1_6": final["test"]["setups_1_6"]["ensemble"]},
            "member_metrics": {
                m: {"name": MEMBERS[m]["name"], "val": sel["members"][m]["seed_averaged"], "test_refit": {k: final["test"]["refit"]["members"][m][k] for k in KEYS}, "test_setups_1_6": {k: final["test"]["setups_1_6"]["members"][m][k] for k in KEYS}}
                for m in frozen["members"]
            },
            "screened_members": {m: {"name": v["name"], "val": v["seed_averaged"]} for m, v in sel["members"].items()},
            "candidates_val": sel["candidates"],
            "hierarchy": {"val": hier_frozen["val"], "test_refit": hier_final["test"]["refit"], "test_setups_1_6": hier_final["test"]["setups_1_6"]},
            "rul": {"val": dsi_metrics(val_logp, val_y, val_seg), "test_refit": dsi_metrics(test_logp, test_y, test_seg), "test_setups_1_6": dsi_metrics(*test16)},
            "fallback": {"model": "inceptiontime", "test_refit": {k: final["test"]["refit"]["members"]["inceptiontime"][k] for k in KEYS}},
        },
    }
    V2.mkdir(parents=True, exist_ok=True)
    (V2 / "comparison.json").write_text(json.dumps(report, indent=2))
    return report


def pct(x):
    return f"{100 * x:.1f}"


def ms(p):
    return f"{p[0]:.1f} +- {p[1]:.1f}"


def attribution(r):
    bf, vf = r["baseline_v1"]["flat"]["test"], r["v2"]["flat"]
    base, only16, refit = 100 * bf["segment_acc"][0], 100 * vf["test_setups_1_6"]["segment_acc"], 100 * vf["test_refit"]["segment_acc"]
    cmp = "below" if only16 < base else "above"
    return f"Where the test gain comes from: trained on setups 1-6 only, like baseline-v1, the seed-averaged v2 ensemble scores {only16:.1f} % per test recording, {cmp} baseline-v1's {base:.1f} %. Refitting the same frozen configuration on setups 1-7 raises it to {refit:.1f} %. The test improvement therefore comes mainly from training on one more setup, not from seed averaging, which helped on validation only."


def markdown(r):
    b, v = r["baseline_v1"], r["v2"]
    bf, vf = b["flat"], v["flat"]
    lines = [
        "# baseline-v1 versus accuracy-v2",
        "",
        "Generated by `python -m src.train.v2_report` from `docs/results/v2/*.json`. " + r["protocol"],
        "",
        "baseline-v1 is the deployed validation-weighted ensemble of single-seed models (mean +- std over seeds 42, 1, 2). accuracy-v2 is the seed-averaged ensemble of the same three architectures (one number: the three seeds are averaged inside the model). Validation scores of both use temperatures and weights fitted on setup 7 and are therefore slightly optimistic; the test columns are the honest comparison.",
        "",
        attribution(r),
        "",
        "## Flat 17-class ensemble (%)",
        "",
        "| Metric | baseline-v1 validation | v2 validation | baseline-v1 test | v2 test (refit on setups 1-7, primary) | v2 test (setups 1-6) |",
        "|---|---|---|---|---|---|",
    ]
    for k in KEYS:
        lines.append(f"| {LABELS[k]} | {ms([100 * x for x in bf['val'][k]])} | {pct(vf['val'][k]) if k in vf['val'] else 'n/a'} | {ms([100 * x for x in bf['test'][k]])} | {pct(vf['test_refit'][k])} | {pct(vf['test_setups_1_6'][k])} |")
    bh, vh = b["hierarchy"], v["hierarchy"]
    lines += [
        "",
        "Rows marked relaxed count a prediction as correct when it is the true scenario or an adjacent severity stage of the same damage sequence (decision V11). They are not 17-class accuracy.",
        "",
        "## Hierarchical classifier (%)",
        "",
        "| Metric | baseline-v1 validation | v2 validation | baseline-v1 test | v2 test (refit, primary) | v2 test (setups 1-6) |",
        "|---|---|---|---|---|---|",
        f"| Stage 1 damage group (5 classes), per recording | {ms(bh['stage1_segment_acc']['val'])} | {pct(vh['val']['stage1']['segment_acc'])} | {ms(bh['stage1_segment_acc']['test'])} | {pct(vh['test_refit']['stage1']['segment_acc'])} | {pct(vh['test_setups_1_6']['stage1']['segment_acc'])} |",
        f"| Stage 1 damage group (5 classes), per window | {ms(bh['stage1_window_acc']['val'])} | {pct(vh['val']['stage1']['window_acc'])} | {ms(bh['stage1_window_acc']['test'])} | {pct(vh['test_refit']['stage1']['window_acc'])} | {pct(vh['test_setups_1_6']['stage1']['window_acc'])} |",
        f"| End to end, 17 classes, per recording | {ms(bh['end_to_end_segment_acc']['val'])} | {pct(vh['val']['end_to_end']['segment_acc'])} | {ms(bh['end_to_end_segment_acc']['test'])} | {pct(vh['test_refit']['end_to_end']['segment_acc'])} | {pct(vh['test_setups_1_6']['end_to_end']['segment_acc'])} |",
        f"| End to end, 17 classes, per window | {ms(bh['end_to_end_window_acc']['val'])} | {pct(vh['val']['end_to_end']['window_acc'])} | {ms(bh['end_to_end_window_acc']['test'])} | {pct(vh['test_refit']['end_to_end']['window_acc'])} | {pct(vh['test_setups_1_6']['end_to_end']['window_acc'])} |",
        f"| Relaxed: end to end within adjacent severity, per recording | {ms(bh['end_to_end_adjacent_segment_acc']['val'])} | {pct(vh['val']['end_to_end']['adjacent_segment_acc'])} | {ms(bh['end_to_end_adjacent_segment_acc']['test'])} | {pct(vh['test_refit']['end_to_end']['adjacent_segment_acc'])} | {pct(vh['test_setups_1_6']['end_to_end']['adjacent_segment_acc'])} |",
        "",
        "Stage 2 with correct routing, test recording accuracy (%):",
        "",
        "| Group | Chance | baseline-v1 | v2 (refit) |",
        "|---|---|---|---|",
    ]
    for g in GROUP_NAMES:
        lines.append(f"| {g} | {100 / len(GROUP_MEMBERS[g]):.0f} | {ms(bh['stage2'][g]['test_segment_acc'])} | {pct(vh['test_refit']['stage2_oracle'][g]['segment_acc'])} |")
    br, vr = b["rul"], v["rul"]
    lines += ["", "## Severity ordering (DSI), recording level", "", "| Metric | baseline-v1 validation | v2 validation | baseline-v1 test | v2 test (refit) |", "|---|---|---|---|---|"]
    for k, lab in (("spearman_rho", "Spearman rho"), ("kendall_tau", "Kendall tau"), ("dsi_mae", "Mean absolute DSI error"), ("tier_accuracy", "Tier accuracy"), ("tier_within_one", "Tier within one step")):
        lines.append(f"| {lab} | {br['val'][k][0]:.3f} | {vr['val'][k]:.3f} | {br['test'][k][0]:.3f} | {vr['test_refit'][k]:.3f} |")
    lines += ["", "RUL in years is not validated: Z24 has no lifespan ground truth (`docs/rul_method.md`).", "", "## Members of the v2 ensemble (%)", "", "| Model | Val window | Val recording | Test window (refit) | Test recording (refit) |", "|---|---|---|---|---|"]
    for m, d in v["member_metrics"].items():
        lines.append(f"| {d['name']}, seeds averaged | {pct(d['val']['window_acc'])} | {pct(d['val']['segment_acc'])} | {pct(d['test_refit']['window_acc'])} | {pct(d['test_refit']['segment_acc'])} |")
    lines += ["", "The single-sensor fallback mode of the app is the InceptionTime row (channel 22 only).", "", "## Test recall per scenario, recording level (%)", "", "| Label | Scenario | baseline-v1 (seed 42) | v2 (refit) |", "|---|---|---|---|"]
    for c, name in enumerate(CLASS_NAMES):
        lines.append(f"| {c} | {name} | {100 * bf['test']['recall_segment_seed42'][c]:.0f} | {100 * vf['test_refit']['recall_segment'][c]:.0f} |")
    lines += ["", "## Test confusion matrix, v2 ensemble (refit), recording level", "", "Rows are true labels, columns predicted labels (0-16).", "", "| | " + " | ".join(str(k) for k in range(N_CLASSES)) + " |", "|---|" + "---|" * N_CLASSES]
    for k, row in enumerate(vf["test_refit"]["confusion_segment"]):
        lines.append(f"| **{k}** | " + " | ".join(str(x) if x else "." for x in row) + " |")
    (RESULTS_DIR / "v2_comparison.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def bundle(r):
    b, v = r["baseline_v1"], r["v2"]
    t, h = v["flat"]["test_refit"], v["hierarchy"]["test_refit"]
    rows = []
    for m, d in v["member_metrics"].items():
        rows.append({"name": f"{d['name']}", "kind": "v2 base model", "val_segment_acc": d["val"]["segment_acc"], "test_window_acc": d["test_refit"]["window_acc"], "test_segment_acc": d["test_refit"]["segment_acc"], "deployed": False})
    rows.append({"name": "Seed-averaged validation-weighted ensemble", "kind": "v2 ensemble", "val_segment_acc": v["flat"]["val"]["segment_acc"], "test_window_acc": t["window_acc"], "test_segment_acc": t["segment_acc"], "deployed": True})
    rows.append({"name": "Hierarchical, end to end", "kind": "v2 hierarchy", "val_segment_acc": v["hierarchy"]["val"]["end_to_end"]["segment_acc"], "test_window_acc": h["end_to_end"]["window_acc"], "test_segment_acc": h["end_to_end"]["segment_acc"], "deployed": False})
    bf = b["flat"]
    rows.append({"name": "baseline-v1 deployed ensemble", "kind": "baseline-v1", "val_segment_acc": bf["val"]["segment_acc"][0], "test_window_acc": bf["test"]["window_acc"][0], "test_segment_acc": bf["test"]["segment_acc"][0], "deployed": False})
    return {
        "version": "accuracy-v2",
        "generated": r["generated"],
        "source": "docs/results/v2/comparison.json",
        "headline": {
            "ensemble_test_segment_acc": t["segment_acc"],
            "ensemble_test_window_acc": t["window_acc"],
            "stage1_test_segment_acc": h["stage1"]["segment_acc"],
            "flat_group_test_segment_acc": t["group_segment_acc"],
            "adjacent_test_segment_acc": t["adjacent_segment_acc"],
            "spearman_rho_test": v["rul"]["test_refit"]["spearman_rho"],
            "baseline_v1_test_segment_acc": bf["test"]["segment_acc"][0],
        },
        "rows": rows,
    }


def write_docs(r):
    b, v = r["baseline_v1"], r["v2"]
    t, h, bf = v["flat"]["test_refit"], v["hierarchy"]["test_refit"], b["flat"]
    vr = v["rul"]["test_refit"]
    mm = v["member_metrics"]
    final = f"""# Final results

Generated by `python -m src.train.v2_report` from the committed result files. Train = setups 1-6, validation = setup 7, test = setups 8-9. Every choice was made on setup 7 only (`docs/decisions.md`). The deployed model is **accuracy-v2**: WaveNet (channels 22-26), InceptionTime (channel 22) and MiniRocket (channels 22-26), each averaged over three seeds, combined by a validation-weighted average, and refitted on setups 1-7 with frozen hyperparameters before the single test evaluation. Chance is 5.9 % for 17 classes and 20 % for 5 groups. The full comparison with baseline-v1, including per-class recall and the confusion matrix, is in [`docs/results/v2_comparison.md`](results/v2_comparison.md); the earlier models are in `docs/results/final_models.md`, `docs/results/ensemble.md` and `docs/results/hierarchical.md`.

## Headline, test setups 8-9 (%)

| Metric | baseline-v1 | accuracy-v2 |
|---|---|---|
| 17-class accuracy, per 60 s recording | {ms([100 * x for x in bf['test']['segment_acc']])} | **{pct(t['segment_acc'])}** |
| 17-class accuracy, per 20 s window | {ms([100 * x for x in bf['test']['window_acc']])} | **{pct(t['window_acc'])}** |
| Damage group, hierarchical Stage 1, per recording | {ms(b['hierarchy']['stage1_segment_acc']['test'])} | {pct(h['stage1']['segment_acc'])} |
| Damage group implied by the flat ensemble, per recording | {ms([100 * x for x in bf['test']['group_segment_acc']])} | {pct(t['group_segment_acc'])} |
| Hierarchical end to end, 17 classes, per recording | {ms(b['hierarchy']['end_to_end_segment_acc']['test'])} | {pct(h['end_to_end']['segment_acc'])} |
| Relaxed, within adjacent severity, per recording (not 17-class accuracy) | {ms([100 * x for x in bf['test']['adjacent_segment_acc']])} | {pct(t['adjacent_segment_acc'])} |
| Severity ordering, Spearman rho (predicted vs defined DSI) | {b['rul']['test']['spearman_rho'][0]:.2f} | {vr['spearman_rho']:.2f} |

{attribution(r)}

## Every model and method of accuracy-v2 (%)

| Model or method | Val window | Val recording | Test window | Test recording |
|---|---|---|---|---|
""" + "\n".join(f"| {d['name']}, seeds averaged | {pct(d['val']['window_acc'])} | {pct(d['val']['segment_acc'])} | {pct(d['test_refit']['window_acc'])} | {pct(d['test_refit']['segment_acc'])} |" for d in mm.values()) + f"""
| **Seed-averaged validation-weighted ensemble (deployed)** | {pct(v['flat']['val']['window_acc'])} | {pct(v['flat']['val']['segment_acc'])} | **{pct(t['window_acc'])}** | **{pct(t['segment_acc'])}** |
| Same ensemble trained on setups 1-6 only | | | {pct(v['flat']['test_setups_1_6']['window_acc'])} | {pct(v['flat']['test_setups_1_6']['segment_acc'])} |
| Hierarchical, hard routing, end to end | {pct(v['hierarchy']['val']['end_to_end']['window_acc'])} | {pct(v['hierarchy']['val']['end_to_end']['segment_acc'])} | {pct(h['end_to_end']['window_acc'])} | {pct(h['end_to_end']['segment_acc'])} |

Screened on validation and not selected (V6, V14, V15): """ + "; ".join(f"{d['name']} {pct(d['val']['window_acc'])} % val window" for m, d in v["screened_members"].items() if m not in v["members"]) + """. Validation numbers use temperatures and weights fitted on setup 7, so they are optimistic; test numbers are the honest ones. Z24 has no lifespan ground truth, so RUL in years is not validated; only the severity ordering is.
"""
    (ROOT / "docs" / "final_results.md").write_text(final, encoding="utf-8")
    pres = f"""# Presentation numbers

Final headline figures of VibraDiagnose (accuracy-v2). **They replace any earlier placeholder or baseline-v1 figures in the slides.** Generated by `python -m src.train.v2_report` from the committed result files. All test figures are on setups 8-9, evaluated once, never used to choose anything.

| Headline | Value | Notes |
|---|---|---|
| Deployed ensemble, 17 classes | **{pct(t['segment_acc'])} %** per 60 s recording, {pct(t['window_acc'])} % per 20 s window | seed-averaged WaveNet + InceptionTime + MiniRocket; chance 5.9 %; baseline-v1 was {bf['test']['segment_acc'][0] * 100:.1f} % per recording; the gain comes from refitting on setups 1-7 (trained on setups 1-6 only, v2 scores {pct(v['flat']['test_setups_1_6']['segment_acc'])} %) |
| Best single model | {max(mm.values(), key=lambda d: d['test_refit']['segment_acc'])['name']}: {pct(max(d['test_refit']['segment_acc'] for d in mm.values()))} % per recording | seeds averaged |
| Damage group, hierarchical Stage 1 | **{pct(h['stage1']['segment_acc'])} %** per recording | 5 groups, chance 20 % |
| Damage group implied by the flat ensemble | {pct(t['group_segment_acc'])} % per recording | 5 groups |
| Hierarchical end to end | {pct(h['end_to_end']['segment_acc'])} % per recording | 17 classes, hard routing |
| Within adjacent severity (relaxed) | {pct(t['adjacent_segment_acc'])} % per recording | relaxed metric, not 17-class accuracy |
| Severity ordering (DSI) | Spearman rho = **{vr['spearman_rho']:.2f}**, tier accuracy {100 * vr['tier_accuracy']:.0f} % ({100 * vr['tier_within_one']:.0f} % within one tier) | validates the ordering only |
| Remaining useful life | model-based estimate with 90 % Monte Carlo interval | **not validated**: Z24 has no lifespan ground truth |

Suggested wording for the RUL slide: "RUL is a model-based prognostic estimate derived from a documented severity ordering and an assumed degradation law. Z24 provides no remaining-life measurements, so only the predicted severity ordering could be validated (Spearman rho = {vr['spearman_rho']:.2f} on held-out setups)."

Context: prior work (Elios-Lab, IEEE OJIES 2024) reports 60-65 % on 5- or 15-class subsets with a different protocol; not comparable to this 17-class, unseen-setup evaluation.
"""
    (ROOT / "docs" / "presentation_numbers.md").write_text(pres, encoding="utf-8")
    table = [
        "| Metric, test setups 8-9 | baseline-v1 | **accuracy-v2 (deployed)** |",
        "|---|---|---|",
        f"| 17 classes, per 60 s recording | {ms([100 * x for x in bf['test']['segment_acc']])} % | **{pct(t['segment_acc'])} %** |",
        f"| 17 classes, per 20 s window | {ms([100 * x for x in bf['test']['window_acc']])} % | **{pct(t['window_acc'])} %** |",
        f"| Damage group, hierarchical Stage 1 (5 classes) | {ms(b['hierarchy']['stage1_segment_acc']['test'])} % | {pct(h['stage1']['segment_acc'])} % |",
        f"| Hierarchical end to end, 17 classes | {ms(b['hierarchy']['end_to_end_segment_acc']['test'])} % | {pct(h['end_to_end']['segment_acc'])} % |",
        f"| Relaxed: within adjacent severity (not 17-class accuracy) | {ms([100 * x for x in bf['test']['adjacent_segment_acc']])} % | {pct(t['adjacent_segment_acc'])} % |",
        f"| Severity ordering, Spearman rho (predicted vs defined DSI) | {b['rul']['test']['spearman_rho'][0]:.2f} | {vr['spearman_rho']:.2f} |",
    ]
    readme = ROOT / "README.md"
    content = readme.read_text(encoding="utf-8")
    start, end = content.index("## Results"), content.index("Every number is on")
    readme.write_text(content[:start] + "## Results\n\n" + "\n".join(table) + "\n\n" + content[end:], encoding="utf-8")


def main():
    r = build()
    markdown(r)
    (V2 / "metrics_bundle.json").write_text(json.dumps(bundle(r), indent=2))
    write_docs(r)
    print((RESULTS_DIR / "v2_comparison.md").read_text(encoding="utf-8")[:3500])


if __name__ == "__main__":
    main()
