import json
import sys
from pathlib import Path

import plotly.graph_objects as go
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parent))

import widgets

from data import (
    API_DOCS_URL,
    ARCH_NAMES,
    DATASET_FACTS,
    HIER_NAMES,
    METHOD_NAMES,
    REPO_URL,
    SHORT_NAMES,
    SPLITS,
    WEB_APP_URL,
    chance_level,
    ensemble,
    experiments_table,
    final_models,
    hierarchical,
    rul_results,
    scenario_names,
    split_counts,
    taxonomy,
    v2_comparison,
)

st.set_page_config(page_title="VibraDiagnose", page_icon="🌉", layout="wide", initial_sidebar_state="collapsed")

T = widgets.tokens()
INK = T["color-ink"]
INK_2 = T["color-ink-2"]
MUTED = T["color-muted"]
FAINT = T["color-faint"]
LINE = T["color-line"]
LINE_2 = T["color-line-2"]
SURFACE = T["color-surface"]
SURFACE_2 = T["color-surface-2"]
ACCENT = T["color-accent"]
ACCENT_SOFT = T["color-accent-soft"]
ACCENT_LINE = T["color-accent-line"]
ACCENT_LIGHT = "#93b4f5"
WARN = T["color-warn"]
GOOD = T["color-good"]
TIER_COLORS = [T[f"color-tier-{i}"] for i in range(5)]
FONT_SANS = T["font-sans"]
FONT_MONO = T["font-mono"]
SPLIT_COLORS = {"train": ACCENT, "val": ACCENT_LIGHT, "test": WARN}
METRIC_COLORS = {"test_segment": ACCENT, "test_window": ACCENT_LIGHT}
HEAT_SCALE = [[0.0, SURFACE_2], [0.25, "#d6e2fd"], [0.5, "#9db8f6"], [0.75, "#4f7be6"], [1.0, T["color-accent-strong"]]]

TEAM_FILE = Path(__file__).resolve().parent / "team.json"

CSS = f"""
<style>
@import url('{widgets.FONTS}');
.stApp {{ background: {SURFACE}; color: {INK}; font-family: {FONT_SANS}; }}
.stApp p, .stApp li, .stApp td, .stApp th, .stApp label, .stApp button {{ font-family: {FONT_SANS}; }}
.stApp code {{ font-family: {FONT_MONO}; }}
.stTabs [data-baseweb="tab-panel"], .stTabs [role="tabpanel"] {{ animation: vd-enter 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }}
.stTabs [role="tablist"] {{ gap: 0.3rem 1.25rem; border-bottom: 1px solid {LINE}; flex-wrap: wrap; }}
.stTabs [data-testid="stTab"] {{ color: {MUTED}; padding: 0.6rem 0; transition: color 160ms ease; }}
.stTabs [data-testid="stTab"] p {{ font-size: 0.98rem; font-weight: 600; color: inherit; }}
.stTabs [data-testid="stTab"]:hover, .stTabs [data-testid="stTab"][data-selected="true"] {{ color: {INK}; }}
.stTabs [data-testid="stTab"]:focus-visible {{ outline: 2px solid {ACCENT}; outline-offset: 4px; border-radius: 4px; }}
.stTabs .react-aria-SelectionIndicator {{ background: {ACCENT} !important; height: 2px; }}
@media (max-width: 640px) {{ .stTabs [role="tablist"] {{ flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-mask-image: linear-gradient(to right, #000 85%, transparent); mask-image: linear-gradient(to right, #000 85%, transparent); padding-right: 2rem; }} .stTabs [role="tablist"]::-webkit-scrollbar {{ display: none; }} .stTabs [data-testid="stTab"] {{ flex: 0 0 auto; }} }}
@keyframes vd-enter {{ from {{ opacity: 0; transform: translateY(8px); }} }}
.stPlotlyChart .barlayer .point path {{ transform-box: fill-box; transform-origin: center bottom; animation: vd-grow-y 760ms cubic-bezier(0.22, 1, 0.36, 1) both; }}
[class*="st-key-vd-h"] .barlayer .point path {{ transform-origin: left center; animation-name: vd-grow-x; }}
.stPlotlyChart .scatterlayer .point {{ animation: vd-fade 600ms 260ms ease-out both; }}
.stPlotlyChart .heatmaplayer {{ animation: vd-fade 700ms ease-out both; }}
@keyframes vd-grow-y {{ from {{ transform: scaleY(0); }} }}
@keyframes vd-grow-x {{ from {{ transform: scaleX(0); }} }}
@keyframes vd-fade {{ from {{ opacity: 0; }} }}
@media (prefers-reduced-motion: reduce) {{ .stApp *, .stApp *::before, .stApp *::after {{ animation: none !important; transition: none !important; }} }}
.block-container {{ padding-top: 2.2rem; padding-bottom: 5rem; max-width: 1180px; }}
header[data-testid="stHeader"] {{ background: transparent; }}
#MainMenu, footer {{ visibility: hidden; }}
.stTabs [data-baseweb="tab-list"] {{ gap: 1.6rem; border-bottom: 1px solid {LINE}; flex-wrap: wrap; }}
.stTabs [data-baseweb="tab"] {{ font-size: 0.98rem; font-weight: 600; padding: 0.6rem 0; margin-right: 1.5rem; color: {MUTED}; background: transparent; transition: color 160ms ease; }}
.stTabs [data-baseweb="tab"]:hover {{ color: {INK}; }}
.stTabs [aria-selected="true"] {{ color: {INK}; }}
.stTabs [data-baseweb="tab-highlight"] {{ background-color: {ACCENT}; height: 2px; }}
.stTabs [data-baseweb="tab-border"] {{ display: none; }}
.vd-brand {{ font-family: {FONT_MONO}; font-size: 0.8rem; font-weight: 500; color: {MUTED}; letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 0.6rem; }}
.vd-brand b {{ color: {INK}; }}
.vd-hero {{ font-size: clamp(2.8rem, 6vw, 4.4rem); font-weight: 700; letter-spacing: -0.035em; line-height: 1.02; color: {INK}; margin: 2.2rem 0 0.9rem; }}
.vd-lede {{ font-size: clamp(1.1rem, 1.8vw, 1.35rem); color: {INK_2}; max-width: 46rem; line-height: 1.5; margin: 0 0 2.8rem; }}
.vd-h2 {{ font-size: clamp(1.9rem, 3.4vw, 2.6rem); font-weight: 600; letter-spacing: -0.02em; color: {INK}; margin: 2.2rem 0 0.5rem; line-height: 1.1; }}
.vd-h3 {{ font-size: 1.15rem; font-weight: 700; color: {INK}; margin: 3rem 0 1rem; padding-top: 1.2rem; border-top: 1px solid {LINE}; }}
.vd-sub {{ font-size: 1.08rem; color: {MUTED}; margin: 0 0 2.2rem; max-width: 46rem; line-height: 1.5; }}
.vd-caption {{ font-size: 0.88rem; color: {MUTED}; margin-top: 0.6rem; line-height: 1.5; }}
.vd-grid {{ display: grid; gap: 1rem; }}
.vd-4 {{ grid-template-columns: repeat(4, minmax(0, 1fr)); }}
.vd-3 {{ grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2rem; }}
.vd-2 {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
@media (max-width: 900px) {{ .vd-4 {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }} .vd-3, .vd-2 {{ grid-template-columns: 1fr; }} }}
.vd-stat {{ border: 1px solid {LINE}; border-radius: 14px; padding: 1.3rem 1.4rem 1.2rem; background: {SURFACE}; box-shadow: 0 1px 2px rgb(15 23 42 / 0.04); transition: box-shadow 240ms ease, transform 240ms ease; }}
.vd-stat:hover {{ box-shadow: 0 8px 24px -12px rgb(15 23 42 / 0.18); transform: translateY(-2px); }}
.vd-stat .k {{ font-size: 0.86rem; color: {MUTED}; font-weight: 500; }}
.vd-stat .v {{ font-family: {FONT_MONO}; font-size: clamp(2.1rem, 3.6vw, 2.8rem); font-weight: 500; letter-spacing: -0.03em; line-height: 1.05; color: {INK}; margin-top: 0.5rem; font-variant-numeric: tabular-nums; }}
.vd-stat .v.sm {{ font-size: clamp(1.8rem, 2.8vw, 2.3rem); }}
.vd-stat .n {{ font-size: 0.84rem; color: {FAINT}; margin-top: 0.45rem; }}
.vd-stat.hl .v {{ color: {ACCENT}; }}
.vd-col {{ border-top: 1px solid {LINE}; padding-top: 1.1rem; }}
.vd-col .k {{ font-size: 0.8rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: {MUTED}; }}
.vd-col .t {{ font-size: 1.25rem; font-weight: 700; color: {INK}; margin-top: 0.5rem; line-height: 1.3; }}
.vd-col .d {{ font-size: 1rem; color: {MUTED}; margin-top: 0.35rem; line-height: 1.5; }}
.vd-steps {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; margin: 0.4rem 0 0.5rem; }}
@media (max-width: 900px) {{ .vd-steps {{ grid-template-columns: 1fr 1fr; row-gap: 1.6rem; }} }}
.vd-step {{ border-top: 2px solid {ACCENT}; padding: 1.1rem 1.6rem 0 0; }}
.vd-step .num {{ font-size: 0.85rem; font-weight: 700; color: {ACCENT}; font-variant-numeric: tabular-nums; }}
.vd-step .t {{ font-size: 1.4rem; font-weight: 700; color: {INK}; margin-top: 0.35rem; letter-spacing: -0.01em; }}
.vd-step .d {{ font-size: 0.98rem; color: {MUTED}; margin-top: 0.4rem; line-height: 1.5; }}
.vd-kv {{ display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border: 1px solid {LINE}; border-radius: 14px; overflow: hidden; }}
@media (max-width: 900px) {{ .vd-kv {{ grid-template-columns: 1fr 1fr; }} }}
.vd-kv > div {{ padding: 1.1rem 1.2rem; border-right: 1px solid {LINE}; }}
.vd-kv > div:last-child {{ border-right: none; }}
.vd-kv .k {{ font-size: 0.84rem; color: {MUTED}; font-weight: 500; }}
.vd-kv .v {{ font-size: 1.12rem; color: {INK}; font-weight: 700; margin-top: 0.35rem; line-height: 1.35; }}
.vd-best {{ display: grid; grid-template-columns: 1.1fr 1.4fr 1fr 1fr; gap: 1.5rem; align-items: end; border: 1px solid {LINE}; border-left: 3px solid {ACCENT}; border-radius: 14px; padding: 1.7rem 1.9rem; margin-bottom: 2.4rem; }}
@media (max-width: 900px) {{ .vd-best {{ grid-template-columns: 1fr 1fr; }} }}
.vd-best .k {{ font-size: 0.8rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: {MUTED}; }}
.vd-best .name {{ font-size: 1.9rem; font-weight: 700; color: {INK}; margin-top: 0.3rem; letter-spacing: -0.02em; }}
.vd-best .big {{ font-family: {FONT_MONO}; font-size: clamp(3rem, 6vw, 4.4rem); font-weight: 500; letter-spacing: -0.04em; line-height: 1; color: {ACCENT}; font-variant-numeric: tabular-nums; }}
.vd-best .mid {{ font-family: {FONT_MONO}; font-size: clamp(2rem, 3.6vw, 2.6rem); font-weight: 500; letter-spacing: -0.03em; line-height: 1; color: {INK}; font-variant-numeric: tabular-nums; }}
.vd-best .l {{ font-size: 0.9rem; color: {MUTED}; margin-top: 0.5rem; }}
table.vd-table {{ width: 100%; border-collapse: collapse; font-size: 1.05rem; margin: 0.2rem 0 0.4rem; }}
table.vd-table th, table.vd-table td {{ border: none !important; border-bottom: 1px solid {LINE} !important; padding: 0.95rem 0.9rem; text-align: right; font-variant-numeric: tabular-nums; }}
table.vd-table th {{ font-size: 0.82rem; font-weight: 600; color: {MUTED}; background: transparent; }}
table.vd-table th:first-child, table.vd-table td:first-child {{ text-align: left; padding-left: 0; }}
table.vd-table td {{ color: {INK_2}; }}
table.vd-table tr.top td {{ color: {INK}; font-weight: 700; }}
table.vd-table tbody tr {{ transition: background-color 150ms ease; }}
table.vd-table tbody tr:hover {{ background: {SURFACE_2}; }}
table.vd-table .pm {{ color: {FAINT}; font-size: 0.82rem; font-weight: 400; margin-left: 0.25rem; }}
table.vd-table .tag {{ font-size: 0.72rem; font-weight: 600; color: {ACCENT}; border: 1px solid {ACCENT_LINE}; background: {ACCENT_SOFT}; border-radius: 4px; padding: 0.1rem 0.4rem; margin-left: 0.6rem; vertical-align: middle; letter-spacing: 0.02em; }}
.vd-list {{ border-top: 2px solid var(--c); padding-top: 1.1rem; }}
.vd-list .t {{ font-size: 1.15rem; font-weight: 700; color: {INK}; margin-bottom: 0.7rem; }}
.vd-list ul {{ margin: 0; padding-left: 1.1rem; }}
.vd-list li {{ font-size: 1rem; color: {MUTED}; margin: 0.5rem 0; line-height: 1.5; }}
.vd-list li b {{ color: {INK}; font-weight: 600; }}
.vd-card {{ border: 1px solid {LINE}; border-radius: 14px; padding: 1.5rem 1.6rem; background: {SURFACE}; height: 100%; }}
.vd-card .num {{ font-size: 0.85rem; font-weight: 700; color: {ACCENT}; font-variant-numeric: tabular-nums; }}
.vd-card .t {{ font-size: 1.3rem; font-weight: 700; color: {INK}; margin-top: 0.5rem; letter-spacing: -0.01em; }}
.vd-card .d {{ font-size: 1rem; color: {MUTED}; margin-top: 0.5rem; line-height: 1.55; }}
.vd-pill {{ display: inline-block; font-size: 0.8rem; font-weight: 600; color: {INK_2}; background: {SURFACE_2}; border: 1px solid {LINE}; border-radius: 999px; padding: 0.22rem 0.7rem; margin: 0.9rem 0.35rem 0 0; }}
.vd-brand a {{ color: {ACCENT}; text-decoration: none; }}
.vd-actions {{ display: flex; flex-wrap: wrap; gap: 0.8rem; margin: -1.4rem 0 2.6rem; }}
.vd-btn {{ display: inline-flex; align-items: center; min-height: 46px; padding: 0 1.2rem; border-radius: 6px; border: 1px solid {ACCENT}; color: {ACCENT} !important; font-weight: 600; text-decoration: none !important; transition: background-color 160ms ease, box-shadow 240ms ease, transform 160ms ease; }}
.vd-btn:hover {{ box-shadow: 0 8px 20px -8px rgb(29 78 216 / 0.45); }}
.vd-btn:active {{ transform: scale(0.97); }}
.vd-btn:first-child {{ background: {ACCENT}; color: #ffffff !important; }}
.vd-steps.vd-steps-6 {{ grid-template-columns: repeat(6, minmax(0, 1fr)); }}
@media (max-width: 1000px) {{ .vd-steps.vd-steps-6 {{ grid-template-columns: 1fr 1fr; row-gap: 1.6rem; }} }}
.vd-warn {{ border: 1px solid {T['color-warn-line']}; background: {T['color-warn-soft']}; border-radius: 14px; padding: 1rem 1.2rem; color: {INK_2}; margin-bottom: 1.6rem; line-height: 1.55; }}
.vd-done {{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.6rem 2rem; }}
@media (max-width: 900px) {{ .vd-done {{ grid-template-columns: 1fr; }} }}
.vd-done-item {{ border-top: 2px solid {ACCENT}; padding-top: 1rem; }}
.vd-done-item .s {{ font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: {GOOD}; }}
.vd-done-item .t {{ font-size: 1.2rem; font-weight: 700; color: {INK}; margin-top: 0.4rem; }}
.vd-done-item .d {{ font-size: 0.98rem; color: {MUTED}; margin-top: 0.35rem; line-height: 1.5; }}
.vd-team {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 1rem; }}
.vd-member {{ border: 1px solid {LINE}; border-radius: 14px; padding: 1.5rem 1.5rem 1.3rem; background: {SURFACE}; }}
.vd-avatar {{ width: 52px; height: 52px; border-radius: 50%; background: {ACCENT_SOFT}; color: {ACCENT}; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 1.05rem; letter-spacing: 0.02em; }}
.vd-member .name {{ font-size: 1.25rem; font-weight: 700; color: {INK}; margin-top: 1rem; letter-spacing: -0.01em; }}
.vd-member .role {{ font-size: 0.86rem; color: {MUTED}; margin-top: 0.2rem; }}
.vd-member .tags {{ margin-top: 0.3rem; }}
</style>
"""




def html(markup):
    st.markdown(markup, unsafe_allow_html=True)


def heading(title, sub=None):
    html(f'<div class="vd-h2">{title}</div>')
    if sub:
        html(f'<div class="vd-sub">{sub}</div>')


def subheading(title):
    html(f'<div class="vd-h3">{title}</div>')


def stat(value, label, note=None, small=False, highlight=False):
    note_html = f'<div class="n">{note}</div>' if note else ""
    cls = "vd-stat hl" if highlight else "vd-stat"
    vcls = "v sm" if small else "v"
    return f'<div class="{cls}"><div class="k">{label}</div><div class="{vcls}">{value}</div>{note_html}</div>'


def base_layout(fig, height, **kwargs):
    fig.update_layout(
        height=height,
        paper_bgcolor=SURFACE,
        plot_bgcolor=SURFACE,
        font=dict(family=FONT_SANS, color=INK_2, size=14),
        transition=dict(duration=500, easing="cubic-in-out"),
        margin=dict(l=8, r=16, t=36, b=8),
        hoverlabel=dict(bgcolor=SURFACE, bordercolor=LINE, font=dict(color=INK, size=13)),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="left", x=0, font=dict(size=13, color=INK_2)),
        **kwargs,
    )
    fig.update_xaxes(gridcolor=LINE, zerolinecolor=LINE, linecolor=LINE, tickfont=dict(color=INK_2))
    fig.update_yaxes(gridcolor=LINE, zerolinecolor=LINE, linecolor=LINE, tickfont=dict(color=INK_2))
    return fig


def show(fig, key=None):
    st.plotly_chart(fig, config={"displayModeBar": False}, width="stretch", key=key)


def initials(name):
    parts = name.split()
    return (parts[0][0] + parts[-1][0]).upper() if len(parts) > 1 else parts[0][:2].upper()


def pm(pair, digits=1):
    return f'{pair[0]:.{digits}f}%<span class="pm">± {pair[1]:.{digits}f}</span>'


def link_button(url, label):
    return f'<a class="vd-btn" href="{url}" target="_blank" rel="noreferrer">{label} &nbsp;&#8599;</a>'


def missing(name):
    html(f'<div class="vd-caption">Result file <code>docs/results/{name}.json</code> is not available yet.</div>')


def flat_rows(final, ens):
    rows = []
    if final:
        for key, name in ARCH_NAMES.items():
            rows.append({"key": key, "name": name, "kind": "Base model", **final["summary"][key]})
    if ens:
        for key in ("simple_average", "val_weighted_average", "stacking"):
            rows.append({"key": key, "name": METHOD_NAMES[key], "kind": "Ensemble", **{k: v for k, v in ens["summary"][key].items()}})
    return rows


def headline(final, ens, hier, rul):
    rows = flat_rows(final, ens)
    best = max(rows, key=lambda r: r["test_segment_acc"][0]) if rows else None
    primary = ens["primary_method"] if ens else None
    return {
        "best": best,
        "primary": primary,
        "primary_test": ens["summary"][primary]["test_segment_acc"] if ens else None,
        "stage1": hier["summary"]["stage1_dedicated"]["test_segment_acc"] if hier else None,
        "hier": hier["summary"]["end_to_end_hard"]["test_segment_acc"] if hier else None,
        "rho": rul["summary"]["test_spearman_rho"] if rul else None,
    }


def render_overview(final, ens, hier, rul, chance, v2=None, n_scenarios=17):
    h = headline(final, ens, hier, rul)
    if v2:
        t, hv = v2["v2"]["flat"]["test_refit"], v2["v2"]["hierarchy"]["test_refit"]
        h["best"] = {"name": "seed-averaged ensemble", "test_segment_acc": [100 * t["segment_acc"], 0.0]}
        h["stage1"] = [100 * hv["stage1"]["segment_acc"], 0.0]
        h["primary_test"] = [100 * t["segment_acc"], 0.0]
        h["primary_label"] = "Seed-averaged validation-weighted ensemble"
        h["rho"] = [v2["v2"]["rul"]["test_refit"]["spearman_rho"], 0.0]
    recordings = int(sum(v.sum() for v in split_counts().values()))
    stats = [
        {"value": n_scenarios, "label": "Damage scenarios", "note": "Progressive damage tests"},
        {"value": recordings, "label": "Bridge recordings", "note": "60 s each, real data"},
    ]
    if h["best"]:
        stats.append({"value": h["best"]["test_segment_acc"][0], "digits": 1, "suffix": "%", "label": "Best 17-class accuracy", "note": f"{h['best']['name']}, {h['best']['test_segment_acc'][0] / chance:.1f}× chance on unseen setups", "highlight": True})
    if h["stage1"]:
        stats.append({"value": h["stage1"][0], "digits": 1, "suffix": "%", "label": "Damage group identified", "note": "Hierarchical Stage 1, 5 groups"})
    widgets.hero(stats, WEB_APP_URL, REPO_URL)
    subheading("Explore the damage scenarios")
    html(f'<div class="vd-sub" style="margin-bottom:1.2rem">Drag the severity index or step through all {n_scenarios} Z24 scenarios. Scenario names and severity values are read from docs/dataset.md and docs/rul_method.md. Hover or tab to a pier, span or the tendons for what damage means there.</div>')
    widgets.explorer(WEB_APP_URL)
    subheading("At a glance")
    cols = [
        ("Models", "WaveNet, InceptionTime, MiniRocket", "Improved with multi-sensor input and tuned on validation only, three seeds each."),
        ("Combined", h.get("primary_label") or METHOD_NAMES.get(h["primary"], "Ensemble"), f"{h['primary_test'][0]:.1f}% per recording on held-out setups." if h["primary_test"] else "Stacked on out-of-fold predictions."),
        ("Prognosis", "Severity index and remaining life", f"Predicted severity follows the defined ordering with Spearman ρ = {h['rho'][0]:.2f} on test data." if h["rho"] else "Model-based, with 90% intervals."),
    ]
    html('<div class="vd-grid vd-3">' + "".join(f'<div class="vd-col"><div class="k">{k}</div><div class="t">{t}</div><div class="d">{d}</div></div>' for k, t, d in cols) + "</div>")


def render_dataset(names):
    heading("Z24 Bridge, Switzerland", "Real vibration data recorded while the bridge was deliberately damaged in 17 controlled steps before demolition.")
    html('<div class="vd-grid vd-4">' + "".join(stat(v, k, n, small=True) for v, k, n in DATASET_FACTS) + "</div>")
    counts = split_counts()
    fig = go.Figure()
    for split, label, setups in SPLITS:
        values = counts[split]
        fig.add_bar(
            y=SHORT_NAMES,
            x=values,
            orientation="h",
            name=f"{label} · {setups.replace('–', '-')}",
            marker=dict(color=SPLIT_COLORS[split], line=dict(color=SURFACE, width=2), cornerradius=3),
            text=[str(values[0])] + [""] * (len(values) - 1),
            textposition="inside",
            insidetextanchor="middle",
            textangle=0,
            constraintext="none",
            textfont=dict(color=INK if split == "val" else "#ffffff", size=12),
            customdata=names,
            hovertemplate="<b>%{customdata}</b><br>" + label + ": %{x} recordings<extra></extra>",
        )
    base_layout(fig, 600, barmode="stack", bargap=0.35)
    fig.update_yaxes(autorange="reversed", tickfont=dict(size=13, color=INK), gridcolor="rgba(0,0,0,0)", linecolor="rgba(0,0,0,0)")
    fig.update_xaxes(title=dict(text="Recordings per scenario", font=dict(color=MUTED, size=12)), range=[0, 92], dtick=10)
    subheading("Recordings per damage scenario")
    show(fig, key="vd-h-dataset")
    html('<div class="vd-caption">Balanced by design: 90 recordings per scenario, split by sensor setup into 60 train, 10 validation and 20 test.</div>')
    tax = taxonomy()
    subheading("Damage groups used by the hierarchical classifier")
    html(
        '<table class="vd-table"><thead><tr><th>Group</th><th style="text-align:left">Scenarios</th></tr></thead><tbody>'
        + "".join(f'<tr><td>{g}</td><td style="text-align:left">{", ".join(SHORT_NAMES[c] for c in tax["members"][g])}</td></tr>' for g in tax["groups"])
        + "</tbody></table>"
    )


def render_pipeline(final):
    heading("Pipeline", "From raw vibration to a diagnosis, a severity index and a remaining-life estimate.")
    channels = "5 fixed sensors (22-26)" if final and final["models"]["wavenet"]["in_channels"] > 1 else "Fixed sensor #22"
    steps = [
        ("01", "Raw data", "1,530 recordings, 27 sensors, 60 s at 100 Hz"),
        ("02", "Preprocessing", f"{channels}, band-pass filtered, 20 s windows"),
        ("03", "Three models", "WaveNet, InceptionTime, MiniRocket, three seeds each"),
        ("04", "Ensemble", "Stacking on out-of-fold predictions"),
        ("05", "Hierarchy", "Damage group first, then the exact scenario"),
        ("06", "Severity and RUL", "Severity index, Monte Carlo remaining life, action"),
    ]
    html('<div class="vd-steps vd-steps-6">' + "".join(f'<div class="vd-step"><div class="num">{n}</div><div class="t">{t}</div><div class="d">{d}</div></div>' for n, t, d in steps) + "</div>")
    subheading("Preprocessing")
    kv = [("Channels", channels), ("Band-pass", "0.5 – 30 Hz"), ("Windows", "20 s, 50% overlap"), ("Normalisation", "Z-score per window"), ("Split", "Setups 1–6 / 7 / 8–9")]
    html('<div class="vd-kv">' + "".join(f'<div><div class="k">{k}</div><div class="v">{v}</div></div>' for k, v in kv) + "</div>")
    table = experiments_table()
    if table:
        subheading("Improvement experiments, validation setup only")
        st.markdown(table.replace("## ", "#### "))
        html('<div class="vd-caption">Every configuration was chosen on validation setup 7. Screening runs never computed test metrics.</div>')


def accuracy_bars(rows, chance, height=430, ymax=None):
    fig = go.Figure()
    for key, label, color in (("test_segment_acc", "Per recording (60 s)", ACCENT), ("test_window_acc", "Per window (20 s)", ACCENT_LIGHT)):
        fig.add_bar(
            x=[r["name"] for r in rows],
            y=[r[key][0] for r in rows],
            error_y=dict(type="data", array=[r[key][1] for r in rows], color=FAINT, thickness=1.2, width=5),
            name=label,
            marker=dict(color=color, line=dict(color=SURFACE, width=2), cornerradius=3),
            text=[f"{r[key][0]:.1f}%" for r in rows],
            textposition="inside",
            insidetextanchor="end",
            textfont=dict(color="#ffffff" if key == "test_segment_acc" else INK, size=14),
            hovertemplate="<b>%{x}</b><br>" + label + ": %{y:.1f}%<extra></extra>",
        )
    fig.add_hline(y=chance, line=dict(color=FAINT, width=1.5, dash="dash"))
    fig.add_annotation(x=1, xref="paper", y=chance, text=f"Chance {chance:.1f}%", showarrow=False, yshift=11, xanchor="right", font=dict(color=MUTED, size=12))
    top = ymax or (max(r["test_segment_acc"][0] for r in rows) + 12)
    base_layout(fig, height, barmode="group", bargap=0.34, bargroupgap=0.06)
    fig.update_yaxes(range=[0, top], ticksuffix="%", dtick=10)
    fig.update_xaxes(tickfont=dict(size=14, color=INK), gridcolor="rgba(0,0,0,0)")
    return fig


def recall_heatmap(rows, height):
    z = [[100 * v for v in r["recall"]] for r in rows]
    heat = go.Figure(
        go.Heatmap(
            z=z,
            x=SHORT_NAMES,
            y=[r["name"] for r in rows],
            colorscale=HEAT_SCALE,
            zmin=0,
            zmax=100,
            xgap=2,
            ygap=2,
            text=[[f"{v:.0f}" for v in row] for row in z],
            texttemplate="%{text}",
            textfont=dict(size=12),
            colorbar=dict(title=dict(text="Recall %", font=dict(color=MUTED, size=12)), tickfont=dict(color=MUTED), thickness=10, outlinewidth=0),
            hovertemplate="<b>%{y}</b><br>%{x}<br>Recall %{z:.0f}%<extra></extra>",
        )
    )
    base_layout(heat, height)
    heat.update_xaxes(tickangle=-40, tickfont=dict(size=12), gridcolor="rgba(0,0,0,0)", linecolor="rgba(0,0,0,0)")
    heat.update_yaxes(autorange="reversed", tickfont=dict(size=14, color=INK), gridcolor="rgba(0,0,0,0)", linecolor="rgba(0,0,0,0)")
    return heat


def render_results(final, chance):
    if not final:
        heading("Base models")
        return missing("final_models")
    rows = [{"key": k, "name": n, **final["summary"][k], "base": final["review2_baseline"][k], "recall": final["models"][k]["test_recall_segment_seed42"], "in": final["models"][k]["in_channels"]} for k, n in ARCH_NAMES.items()]
    rows.sort(key=lambda r: -r["test_segment_acc"][0])
    best = rows[0]
    heading("Base models", f"Final versions after Part 1 improvements. Accuracy on held-out sensor setups, mean of three seeds. Chance is {chance:.1f}%.")
    html(
        f'<div class="vd-best"><div><div class="k">Best base model</div><div class="name">{best["name"]}</div></div>'
        f'<div><div class="big">{best["test_segment_acc"][0]:.1f}%</div><div class="l">per 60 s recording</div></div>'
        f'<div><div class="mid">{best["test_window_acc"][0]:.1f}%</div><div class="l">per 20 s window</div></div>'
        f'<div><div class="mid">{best["test_segment_acc"][0] - best["base"]["test_segment_acc"][0]:+.1f}</div><div class="l">points vs Review 2</div></div></div>'
    )
    body = "".join(
        f'<tr class="{"top" if r is best else ""}"><td>{r["name"]}</td><td>{r["in"]} ch</td><td>{pm(r["test_segment_acc"])}</td><td>{pm(r["test_window_acc"])}</td>'
        f'<td>{pm(r["val_segment_acc"])}</td><td>{r["base"]["test_segment_acc"][0]:.1f}%</td></tr>'
        for r in rows
    )
    html('<table class="vd-table"><thead><tr><th>Model</th><th>Input</th><th>Test, per recording</th><th>Test, per window</th><th>Validation, per recording</th><th>Review 2 test, per recording</th></tr></thead><tbody>' + body + "</tbody></table>")
    subheading("Test accuracy")
    show(accuracy_bars(rows, chance))
    subheading("Recall per damage scenario, test set, seed 42")
    show(recall_heatmap(rows, 290))
    strong = sorted(range(17), key=lambda c: -max(r["recall"][c] for r in rows))[:4]
    weak = sorted(range(17), key=lambda c: max(r["recall"][c] for r in rows))[:4]
    html('<div style="height:1.6rem"></div>')
    c1, c2 = st.columns(2, gap="large")
    with c1:
        html(f'<div class="vd-list" style="--c:{GOOD}"><div class="t">Best recognised scenarios</div><ul>' + "".join(f"<li><b>{SHORT_NAMES[c]}</b>, up to {100 * max(r['recall'][c] for r in rows):.0f}% recall</li>" for c in strong) + "</ul></div>")
    with c2:
        html(f'<div class="vd-list" style="--c:{WARN}"><div class="t">Hardest scenarios</div><ul>' + "".join(f"<li><b>{SHORT_NAMES[c]}</b>, at most {100 * max(r['recall'][c] for r in rows):.0f}% recall</li>" for c in weak) + "</ul></div>")


def render_ensemble(final, ens, chance):
    heading("Stacking ensemble", "WaveNet, InceptionTime and MiniRocket combined three ways. The meta-learner never saw the validation or test setups.")
    if not ens:
        return missing("ensemble")
    rows = flat_rows(final, ens)
    primary = ens["primary_method"]
    rows.sort(key=lambda r: -r["test_segment_acc"][0])
    body = "".join(
        f'<tr class="{"top" if r["key"] == primary else ""}"><td>{r["name"]}{"<span class=tag>DEPLOYED</span>" if r["key"] == primary else ""}</td><td>{r["kind"]}</td>'
        f'<td>{pm(r["test_segment_acc"])}</td><td>{pm(r["test_window_acc"])}</td><td>{pm(r["val_segment_acc"])}</td></tr>'
        for r in rows
    )
    html('<table class="vd-table"><thead><tr><th>Method</th><th>Type</th><th>Test, per recording</th><th>Test, per window</th><th>Validation, per recording</th></tr></thead><tbody>' + body + "</tbody></table>")
    html(f'<div class="vd-caption">Meta-learner: logistic regression on calibrated log-probabilities, fitted on {ens["n_oof_windows"]:,} out-of-fold windows from training setups 1–6 (C = {ens["meta_c"]:g}, chosen by leave-one-setup-out). The deployed method was chosen on validation recording accuracy.</div>')
    subheading("Test accuracy")
    show(accuracy_bars(rows, chance))
    s42 = ens["per_seed"]["42"]["test"]
    cm = s42[primary]["confusion_segment"]
    fig = go.Figure(
        go.Heatmap(
            z=cm,
            x=SHORT_NAMES,
            y=SHORT_NAMES,
            colorscale=HEAT_SCALE,
            xgap=1,
            ygap=1,
            text=[[str(v) if v else "" for v in row] for row in cm],
            texttemplate="%{text}",
            textfont=dict(size=11),
            showscale=False,
            hovertemplate="True: %{y}<br>Predicted: %{x}<br>%{z} recordings<extra></extra>",
        )
    )
    base_layout(fig, 640)
    fig.update_xaxes(tickangle=-40, tickfont=dict(size=11), title=dict(text="Predicted", font=dict(color=MUTED, size=12)), gridcolor="rgba(0,0,0,0)")
    fig.update_yaxes(autorange="reversed", tickfont=dict(size=11), title=dict(text="True", font=dict(color=MUTED, size=12)), gridcolor="rgba(0,0,0,0)")
    subheading(f"Confusion matrix · {METHOD_NAMES[primary]} · test, seed 42")
    show(fig)
    html('<div class="vd-caption">20 test recordings per scenario. Rows are the true scenario.</div>')


def render_hierarchical(hier, ens):
    heading("Hierarchical classifier", "Stage 1 identifies the damage group; a specialist for that group then names the exact scenario.")
    if not hier:
        return missing("hierarchical")
    s = hier["summary"]
    html(
        '<div class="vd-grid vd-4">'
        + stat(f"{s['stage1_dedicated']['test_segment_acc'][0]:.1f}%", "Stage 1 · damage group", "5 groups, chance 20%", highlight=True)
        + stat(f"{s['stage1_from_flat_ensemble']['test_segment_acc'][0]:.1f}%", "Group implied by flat ensemble", "Same 5 groups")
        + stat(f"{s['end_to_end_hard']['test_segment_acc'][0]:.1f}%", "Hierarchical, 17 classes", "Hard routing, end to end")
        + stat(f"{s['flat_ensemble']['test_segment_acc'][0]:.1f}%", "Flat ensemble, 17 classes", METHOD_NAMES.get(hier["flat_method"], ""))
        + "</div>"
    )
    order = ["stage1_dedicated", "stage1_from_flat_ensemble", "end_to_end_hard", "end_to_end_soft", "end_to_end_hard_flat_stage1", "flat_ensemble"]
    body = "".join(f'<tr><td>{HIER_NAMES[k]}</td><td>{pm(s[k]["test_segment_acc"])}</td><td>{pm(s[k]["test_window_acc"])}</td><td>{pm(s[k]["val_segment_acc"])}</td></tr>' for k in order)
    subheading("Accuracy by level, test setups")
    html('<table class="vd-table"><thead><tr><th>Level</th><th>Test, per recording</th><th>Test, per window</th><th>Validation, per recording</th></tr></thead><tbody>' + body + "</tbody></table>")
    tax = taxonomy()
    st2 = hier["stage2_summary"]
    groups = tax["groups"]
    fig = go.Figure()
    fig.add_bar(x=groups, y=[st2[g]["test_segment_acc"][0] for g in groups], error_y=dict(type="data", array=[st2[g]["test_segment_acc"][1] for g in groups], color=FAINT, thickness=1.2, width=5), name="Specialist accuracy", marker=dict(color=ACCENT, cornerradius=3), text=[f"{st2[g]['test_segment_acc'][0]:.0f}%" for g in groups], textposition="inside", insidetextanchor="end", textfont=dict(color="#ffffff", size=14))
    fig.add_scatter(x=groups, y=[100 / len(tax["members"][g]) for g in groups], mode="markers", name="Chance", marker=dict(symbol="line-ew", size=40, line=dict(width=2.5, color=WARN)))
    base_layout(fig, 400)
    fig.update_yaxes(range=[0, 105], ticksuffix="%")
    fig.update_xaxes(tickfont=dict(size=14, color=INK), gridcolor="rgba(0,0,0,0)")
    subheading("Stage 2 specialists, when routed to the correct group")
    show(fig)
    html(f'<div class="vd-caption">{hier["comparison_text"]}</div>')


def render_v2(cmp, chance):
    heading("Accuracy push: baseline-v1 versus accuracy-v2", "Every choice made on validation setup 7; the final models were refitted on setups 1-7 and evaluated once on test setups 8-9.")
    if not cmp:
        return missing("v2/comparison")
    b, v = cmp["baseline_v1"], cmp["v2"]
    bf, vt, vh = b["flat"], v["flat"]["test_refit"], v["hierarchy"]["test_refit"]
    html(
        '<div class="vd-grid vd-4">'
        + stat(f"{100 * vt['segment_acc']:.1f}%", "v2 ensemble · per recording", f"baseline-v1 {100 * bf['test']['segment_acc'][0]:.1f}%", highlight=True)
        + stat(f"{100 * vt['window_acc']:.1f}%", "v2 ensemble · per window", f"baseline-v1 {100 * bf['test']['window_acc'][0]:.1f}%")
        + stat(f"{100 * vh['stage1']['segment_acc']:.1f}%", "Damage group · Stage 1", f"baseline-v1 {b['hierarchy']['stage1_segment_acc']['test'][0]:.1f}%")
        + stat(f"{100 * vt['adjacent_segment_acc']:.1f}%", "Within adjacent severity", "Relaxed metric, not 17-class")
        + "</div>"
    )
    rows = [
        ("17 classes, per 60 s recording", bf["test"]["segment_acc"][0], vt["segment_acc"], v["flat"]["test_setups_1_6"]["segment_acc"]),
        ("17 classes, per 20 s window", bf["test"]["window_acc"][0], vt["window_acc"], v["flat"]["test_setups_1_6"]["window_acc"]),
        ("Damage group from flat ensemble, per recording", bf["test"]["group_segment_acc"][0], vt["group_segment_acc"], v["flat"]["test_setups_1_6"]["group_segment_acc"]),
        ("Relaxed: within adjacent severity, per recording", bf["test"]["adjacent_segment_acc"][0], vt["adjacent_segment_acc"], v["flat"]["test_setups_1_6"]["adjacent_segment_acc"]),
        ("Hierarchical Stage 1, per recording", b["hierarchy"]["stage1_segment_acc"]["test"][0] / 100, vh["stage1"]["segment_acc"], v["hierarchy"]["test_setups_1_6"]["stage1"]["segment_acc"]),
        ("Hierarchical end to end, per recording", b["hierarchy"]["end_to_end_segment_acc"]["test"][0] / 100, vh["end_to_end"]["segment_acc"], v["hierarchy"]["test_setups_1_6"]["end_to_end"]["segment_acc"]),
    ]
    body = "".join(f"<tr><td>{n}</td><td>{100 * a:.1f}%</td><td><b>{100 * c:.1f}%</b></td><td>{100 * d:.1f}%</td></tr>" for n, a, c, d in rows)
    subheading("Test setups 8-9")
    html('<table class="vd-table"><thead><tr><th>Metric</th><th>baseline-v1</th><th>v2, refit on setups 1-7</th><th>v2, setups 1-6 only</th></tr></thead><tbody>' + body + "</tbody></table>")
    html('<div class="vd-caption">baseline-v1 values are means over three single-seed models. v2 averages the three seeds inside each model. The setups 1-6 column shows how much of the change comes from adding setup 7 to training.</div>')
    names = SHORT_NAMES
    fig = go.Figure()
    fig.add_bar(x=names, y=[100 * r for r in bf["test"]["recall_segment_seed42"]], name="baseline-v1 (seed 42)", marker=dict(color=FAINT, cornerradius=3))
    fig.add_bar(x=names, y=[100 * r for r in vt["recall_segment"]], name="accuracy-v2", marker=dict(color=ACCENT, cornerradius=3))
    base_layout(fig, 420, barmode="group")
    fig.update_yaxes(range=[0, 105], ticksuffix="%")
    subheading("Test recall per scenario, per recording")
    show(fig)
    cm = vt["confusion_segment"]
    heat = go.Figure(go.Heatmap(z=cm, x=names, y=names, colorscale=[[0, SURFACE], [1, ACCENT]], showscale=False, text=[[str(x) if x else "" for x in row] for row in cm], texttemplate="%{text}", hovertemplate="true %{y}<br>predicted %{x}<br>%{z} recordings<extra></extra>"))
    base_layout(heat, 560)
    heat.update_yaxes(autorange="reversed", title="True scenario")
    heat.update_xaxes(title="Predicted scenario", tickangle=-45)
    subheading("Test confusion matrix, accuracy-v2, per recording")
    show(heat)
    sm = v["screened_members"]
    lines = "".join(f"<li><b>{d['name']}</b>: {100 * d['val']['window_acc']:.1f}% validation window accuracy{' (in the ensemble)' if m in v['members'] else ''}</li>" for m, d in sm.items())
    subheading("Screened on validation")
    html(f'<div class="vd-list" style="--c:{ACCENT}"><ul>{lines}</ul></div>')
    html('<div class="vd-caption">Spectral (Welch log-PSD) features helped InceptionTime on its own but lowered validation accuracy inside the ensemble, so the final ensemble keeps the three original architectures, each averaged over three seeds. Seed averaging raised validation accuracy, but on test the gain comes from refitting on setups 1-7: trained on setups 1-6 only, v2 scores below baseline-v1 (third column of the table). Full decision log in docs/decisions.md.</div>')


def render_rul(rul):
    heading("Severity and remaining useful life", "A documented Damage Severity Index per scenario, turned into a remaining-life distribution by a degradation model.")
    if not rul:
        return missing("rul")
    html(f'<div class="vd-warn"><b>Read this first.</b> {rul["note"]} The remaining useful life is a model-based prognostic estimate derived from the severity ordering.</div>')
    s = rul["summary"]
    html(
        '<div class="vd-grid vd-4">'
        + stat(f"{s['test_spearman_rho'][0]:.2f}", "Spearman ρ, test", "Predicted vs defined DSI", highlight=True)
        + stat(f"{s['test_kendall_tau'][0]:.2f}", "Kendall τ, test", "Rank agreement")
        + stat(f"{s['test_dsi_mae'][0]:.2f}", "Mean DSI error", "On a 0–1 scale")
        + stat(f"{100 * s['test_tier_accuracy'][0]:.0f}%", "Severity tier correct", f"{100 * s['test_tier_within_one'][0]:.0f}% within one tier")
        + "</div>"
    )
    tax = taxonomy()
    tier_colors = TIER_COLORS
    pc = rul["per_seed"]["42"]["test"]["per_class"]
    order = sorted(range(17), key=lambda c: tax["dsi"][c])
    fig = go.Figure()
    fig.add_bar(x=[SHORT_NAMES[c] for c in order], y=[tax["dsi"][c] for c in order], name="Defined DSI", marker=dict(color=[tier_colors[next(i for i, t in enumerate(tax["tiers"]) if t["lower"] <= tax["dsi"][c] < t["upper"])] for c in order], cornerradius=3, opacity=0.85))
    fig.add_scatter(x=[SHORT_NAMES[c] for c in order], y=[pc[str(c)]["mean_pred_dsi"] for c in order], error_y=dict(type="data", array=[pc[str(c)]["sd_pred_dsi"] for c in order], color=FAINT, thickness=1.2, width=4), mode="markers", name="Mean predicted DSI, test", marker=dict(color=INK, size=9))
    base_layout(fig, 460)
    fig.update_yaxes(range=[0, 1.08], title=dict(text="Damage Severity Index", font=dict(color=MUTED, size=12)))
    fig.update_xaxes(tickangle=-40, tickfont=dict(size=12), gridcolor="rgba(0,0,0,0)")
    subheading("Defined severity vs what the ensemble predicts, test recordings, seed 42")
    show(fig)
    ex = rul["test_rul_by_true_class_seed42"]
    fig2 = go.Figure()
    fig2.add_scatter(
        x=[SHORT_NAMES[c] for c in order],
        y=[ex[str(c)]["median_rul_years"] for c in order],
        error_y=dict(type="data", symmetric=False, array=[ex[str(c)]["median_upper"] - ex[str(c)]["median_rul_years"] for c in order], arrayminus=[ex[str(c)]["median_rul_years"] - ex[str(c)]["median_lower"] for c in order], color=FAINT, thickness=1.2, width=4),
        mode="markers",
        marker=dict(color=ACCENT, size=10),
        name="Median RUL with typical 90% interval",
    )
    base_layout(fig2, 420)
    fig2.update_yaxes(rangemode="tozero", title=dict(text="Model-based RUL (years)", font=dict(color=MUTED, size=12)))
    fig2.update_xaxes(tickangle=-40, tickfont=dict(size=12), gridcolor="rgba(0,0,0,0)")
    subheading("Model-based remaining useful life by true scenario, test recordings")
    show(fig2)
    model = rul["rul_model"]
    html(f'<div class="vd-caption">DSI(t) = (t / L)<sup>β</sup>, L ~ Normal({model["design_life_mean"]:.0f}, {model["design_life_sd"]:.0f}) years, β ~ Uniform({model["beta_low"]}, {model["beta_high"]}), {model["n_samples"]:,} Monte Carlo draws, {100 * model["interval"]:.0f}% intervals. Full method in docs/rul_method.md.</div>')
    subheading("Maintenance action per severity tier")
    html('<table class="vd-table"><thead><tr><th>Tier</th><th>DSI range</th><th style="text-align:left">Action</th><th>Urgency</th></tr></thead><tbody>' + "".join(f'<tr><td>{t["name"]}</td><td>{t["lower"]:.2f}–{min(t["upper"], 1):.2f}</td><td style="text-align:left">{t["action"]}</td><td>{t["urgency"]}</td></tr>' for t in tax["tiers"]) + "</tbody></table>")


def render_decisions():
    heading("Engineering decisions", "Choices that make the results trustworthy.")
    cards = [
        ("01", "Data-driven sensor choice", "Sensors 0–21 move between setups; 22–26 stay fixed. The models use only the fixed reference sensors.", "Fixed location"),
        ("02", "A mistake caught and fixed", "The first metric picked a moving sensor (#1). A similarity test exposed it before final training.", "Self-corrected"),
        ("03", "Split by setup, not at random", "Train on setups 1–6, tune on setup 7, test on setups 8–9.", "6 / 1 / 2 setups"),
        ("04", "Test setups untouched", "Screening runs never computed test metrics. Every hyperparameter, checkpoint and ensemble choice used setups 1–7 only.", "No test tuning"),
        ("05", "Stacking without leakage", "The meta-learner learns from out-of-fold predictions on the training setups, never from validation or test.", "Out-of-fold"),
        ("06", "Honest prognosis", "Z24 has no lifespan labels, so RUL is labelled model-based and only the severity ordering is validated.", "No overclaiming"),
    ]
    html('<div class="vd-grid vd-2">' + "".join(f'<div class="vd-card"><div class="num">{n}</div><div class="t">{t}</div><div class="d">{d}</div><span class="vd-pill">{p}</span></div>' for n, t, d, p in cards) + "</div>")


def render_complete(final, ens, hier, rul, v2=None):
    h = headline(final, ens, hier, rul)
    heading("Project complete", "Every planned phase has been delivered.")
    done = [
        ("Data and core models", "Verified Z24 pipeline; WaveNet, MiniRocket and InceptionTime"),
        ("Model improvements", "Multi-sensor input, augmentation and regularisation experiments, three seeds"),
        ("Ensemble", f"{METHOD_NAMES.get(h['primary'], '')} (chosen on validation): {h['primary_test'][0]:.1f}% per test recording" if h["primary_test"] else "Average and stacking ensembles"),
        ("Hierarchical classifier", f"Damage group right for {h['stage1'][0]:.1f}% of test recordings" if h["stage1"] else "Group, then scenario"),
        ("Severity and RUL", f"Severity ordering ρ = {h['rho'][0]:.2f}; model-based RUL with 90% intervals" if h["rho"] else "Model-based RUL"),
        ("Web application", "FastAPI + React app with uploads, built-in test recordings and full diagnosis"),
        ("Accuracy push", f"Seed-averaged ensemble refitted on setups 1-7: {100 * v2['v2']['flat']['test_refit']['segment_acc']:.1f}% per test recording" if v2 else "Validation-only selection, refit, single test run"),
    ]
    html('<div class="vd-done">' + "".join(f'<div class="vd-done-item"><div class="s">Done</div><div class="t">{t}</div><div class="d">{d}</div></div>' for t, d in done) + "</div>")
    html(f'<div class="vd-actions" style="margin-top:2rem">{link_button(WEB_APP_URL, "Open the web app")}{link_button(API_DOCS_URL, "API documentation")}</div>')
    subheading("Future work")
    future = [
        ("<b>Temperature compensation.</b> Reference 1 is still confused with late tendon damage; regressing out environmental effects using the Z24 long-term monitoring data is the clearest next gain."),
        ("<b>More structures.</b> All results come from one bridge. Transfer to other monitored bridges would test whether the models learn damage or Z24 specifics."),
        ("<b>Real lifespan data.</b> RUL needs run-to-failure or long-term inspection records to be calibrated; the current estimate is a documented assumption."),
        ("<b>Stage separation.</b> Neighbouring stages such as 2 vs 4 ruptured tendons remain hard with a few fixed sensors; modal features or more sensors may help."),
    ]
    html(f'<div class="vd-list" style="--c:{ACCENT}"><ul>' + "".join(f"<li>{x}</li>" for x in future) + "</ul></div>")


def render_team(members):
    heading("Team", "Module ownership across the project.")
    cards = []
    for m in members:
        tags = "".join(f'<span class="vd-pill">{t}</span>' for t in m["modules"])
        count = len(m["modules"])
        role = f'{count} module{"s" if count != 1 else ""}'
        cards.append(f'<div class="vd-member"><div class="vd-avatar">{initials(m["name"])}</div><div class="name">{m["name"]}</div><div class="role">{role}</div><div class="tags">{tags}</div></div>')
    html('<div class="vd-team">' + "".join(cards) + "</div>")


def main():
    html(CSS)
    final, ens, hier, rul = final_models(), ensemble(), hierarchical(), rul_results()
    v2 = v2_comparison()
    names = scenario_names()
    chance = chance_level()
    members = json.loads(TEAM_FILE.read_text(encoding="utf-8")) if TEAM_FILE.exists() else []
    html(f'<div class="vd-brand"><b>VibraDiagnose</b> &nbsp;·&nbsp; Z24 Bridge structural health monitoring &nbsp;·&nbsp; <a href="{WEB_APP_URL}" target="_blank" rel="noreferrer">Web app &#8599;</a></div>')
    labels = ["Overview", "Dataset", "Pipeline", "Base models", "Ensemble", "Hierarchical", "Accuracy v2", "Severity & RUL", "Decisions", "Project complete"]
    if members:
        labels.append("Team")
    tabs = st.tabs(labels)
    with tabs[0]:
        render_overview(final, ens, hier, rul, chance, v2, len(names))
    with tabs[1]:
        render_dataset(names)
    with tabs[2]:
        render_pipeline(final)
    with tabs[3]:
        render_results(final, chance)
    with tabs[4]:
        render_ensemble(final, ens, chance)
    with tabs[5]:
        render_hierarchical(hier, ens)
    with tabs[6]:
        render_v2(v2, chance)
    with tabs[7]:
        render_rul(rul)
    with tabs[8]:
        render_decisions()
    with tabs[9]:
        render_complete(final, ens, hier, rul, v2)
    if members:
        with tabs[10]:
            render_team(members)


main()
