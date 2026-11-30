import html as html_lib
import json
import re
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

ROOT = Path(__file__).resolve().parents[1]
TOKENS_FILE = ROOT / "web" / "src" / "design" / "tokens.css"
BUNDLE_FILE = Path(__file__).resolve().parent / "assets" / "vd-bridge.js"
DOCS = ROOT / "docs"
FONTS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"


def tokens_css():
    text = TOKENS_FILE.read_text(encoding="utf-8")
    return re.sub(r"@theme(\s+static)?\s*\{", ":root {", text, count=1)


def tokens():
    return dict(re.findall(r"--([a-z0-9-]+):\s*([^;]+);", TOKENS_FILE.read_text(encoding="utf-8")))


def bundle():
    return BUNDLE_FILE.read_text(encoding="utf-8")


def docs_payload():
    return {
        "dataset": (DOCS / "dataset.md").read_text(encoding="utf-8"),
        "rul": (DOCS / "rul_method.md").read_text(encoding="utf-8"),
    }


def safe_json(value):
    return json.dumps(value).replace("</", "<\\/")


BASE_CSS = """
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--color-surface); color: var(--color-ink); font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
body { font-size: 16px; line-height: 1.55; overflow: hidden; }
a { color: inherit; }
.eyebrow { display: inline-flex; align-items: center; gap: 10px; font-family: var(--font-mono); font-size: 12.5px; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-accent); }
.eyebrow::before { content: ""; width: 18px; height: 1.5px; background: currentColor; }
.btn { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 20px; border-radius: var(--radius-sm); font-weight: 600; font-size: 16px; text-decoration: none; transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 240ms var(--ease-out), transform 160ms ease; }
.btn:active { transform: scale(0.97); }
.btn-primary { background: var(--color-accent); color: #fff; box-shadow: 0 1px 2px rgb(29 78 216 / 0.25); }
.btn-primary:hover { background: var(--color-accent-strong); box-shadow: 0 8px 20px -8px rgb(29 78 216 / 0.55); }
.btn-ghost { border: 1px solid var(--color-line-2); background: var(--color-surface); color: var(--color-ink-2); }
.btn-ghost:hover { border-color: var(--color-accent); color: var(--color-accent); }
:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; border-radius: 6px; }
.enter { animation: enter 420ms var(--ease-out) both; }
@keyframes enter { from { opacity: 0; transform: translateY(10px); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
"""

AUTOSIZE_JS = """
(function () {
  var frame = null;
  try { frame = window.frameElement; } catch (e) { frame = null; }
  if (!frame) return;
  var fit = function () {
    var h = Math.ceil(document.documentElement.getBoundingClientRect().height);
    if (h > 0) frame.style.height = h + "px";
  };
  new ResizeObserver(fit).observe(document.documentElement);
  window.addEventListener("load", fit);
  fit();
})();
"""


def shell(body, script, height):
    native = hasattr(st, "iframe")
    autosize = "" if native else f"<script>{AUTOSIZE_JS}</script>"
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="{FONTS}" rel="stylesheet">
<style>{tokens_css()}{BASE_CSS}</style></head><body>{body}
<script>{bundle()}</script><script>{script}</script>{autosize}</body></html>"""
    if native:
        st.iframe(page, height="content")
    else:
        components.html(page, height=height, scrolling=False)


HERO_CSS = """
.hero { padding: 8px 2px 8px; }
.hero h1 { margin: 18px 0 0; font-size: clamp(2.5rem, 6vw, 4.2rem); font-weight: 600; line-height: 1.02; letter-spacing: -0.035em; max-width: 15ch; }
.hero p.lede { margin: 18px 0 0; max-width: 44rem; font-size: clamp(1.05rem, 1.8vw, 1.25rem); color: var(--color-ink-2); line-height: 1.55; }
.hero .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }
.hero .stage { margin-top: 28px; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 22px; }
@media (max-width: 760px) { .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.stat { border: 1px solid var(--color-line); border-radius: var(--radius-lg); padding: 18px 18px 16px; background: var(--color-surface); box-shadow: var(--shadow-card); }
.stat .k { font-size: 12.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-muted); }
.stat .v { margin-top: 10px; font-family: var(--font-mono); font-weight: 500; font-size: clamp(1.9rem, 3.4vw, 2.6rem); letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--color-ink); }
.stat.hl .v { color: var(--color-accent); }
.stat .n { margin-top: 8px; font-size: 13.5px; color: var(--color-muted); line-height: 1.45; }
"""

HERO_JS = """
(function () {
  var data = __DATA__;
  var catalog = VDBridge.parseCatalog(data.docs.dataset, data.docs.rul);
  var host = document.getElementById("bridge");
  var bridge = VDBridge.createBridge(host, { tiers: catalog.tiers, spans: catalog.spans, totalTendons: catalog.totalTendons, anchors: catalog.anchors, parts: VDBridge.partInfo(catalog), label: "Illustrative Z24 bridge" });
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduced) {
    bridge.set({ asm: 0 }, { animate: false });
    requestAnimationFrame(function () {
      bridge.set({ asm: 1 }, { duration: 2400 });
      bridge.onSettle(function () {
        var stage = document.getElementById("bridge");
        var on = function (v) { bridge.set({ vib: v ? 2.2 : 0 }, { animate: false }); };
        if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { on(e.some(function (x) { return x.isIntersecting; })); }).observe(stage);
        else on(true);
      });
    });
  }
  var els = document.querySelectorAll("[data-count]");
  var seen = false;
  var run = function () {
    if (seen) return;
    seen = true;
    els.forEach(function (el) {
      var target = parseFloat(el.getAttribute("data-count"));
      var digits = parseInt(el.getAttribute("data-digits") || "0", 10);
      var suffix = el.getAttribute("data-suffix") || "";
      var fmt = function (v) { return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix; };
      if (reduced) { el.textContent = fmt(target); return; }
      var start = performance.now();
      var tick = function (now) {
        var u = Math.min(1, (now - start) / 1100);
        var e = 1 - Math.pow(1 - u, 3);
        el.textContent = fmt(target * e);
        if (u < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) { if (entries.some(function (e) { return e.isIntersecting; })) { run(); io.disconnect(); } });
    io.observe(document.querySelector(".stats"));
  } else run();
})();
"""


def hero(stats, app_url, repo_url):
    cards = "".join(
        f'<div class="stat{" hl" if s.get("highlight") else ""}"><div class="k">{html_lib.escape(s["label"])}</div>'
        f'<div class="v" data-count="{s["value"]}" data-digits="{s.get("digits", 0)}" data-suffix="{html_lib.escape(s.get("suffix", ""))}">{s["value"]:,.{s.get("digits", 0)}f}{html_lib.escape(s.get("suffix", ""))}</div>'
        f'<div class="n">{html_lib.escape(s.get("note", ""))}</div></div>'
        for s in stats
    )
    body = f"""<style>{HERO_CSS}</style><div class="hero">
<div class="eyebrow enter">Z24 Bridge · structural health monitoring</div>
<h1 class="enter">VibraDiagnose</h1>
<p class="lede enter">Identifying structural damage on the Z24 Bridge from its fixed reference accelerometers, then estimating damage severity, a model-based remaining useful life and the maintenance action.</p>
<div class="actions enter"><a class="btn btn-primary" href="{app_url}" target="_blank" rel="noreferrer">Try the app &#8599;</a><a class="btn btn-ghost" href="{repo_url}" target="_blank" rel="noreferrer">Source code</a></div>
<div class="stage" id="bridge"></div>
<div class="stats">{cards}</div></div>"""
    script = HERO_JS.replace("__DATA__", safe_json({"docs": docs_payload()}))
    shell(body, script, 760)


EXPLORER_CSS = """
.wrap { border: 1px solid var(--color-line); border-radius: var(--radius-lg); padding: 24px; background: var(--color-surface); box-shadow: var(--shadow-card); }
@media (max-width: 560px) { .wrap { padding: 16px; } }
.cta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-top: 16px; padding: 18px 22px; border-radius: var(--radius-lg); background: var(--color-accent-soft); border: 1px solid var(--color-accent-line); }
.cta b { display: block; font-size: 17px; color: var(--color-ink); }
.cta span { font-size: 14.5px; color: var(--color-ink-2); }
"""

EXPLORER_JS = """
(function () {
  var data = __DATA__;
  var catalog = VDBridge.parseCatalog(data.docs.dataset, data.docs.rul);
  VDBridge.mountExplorer(document.getElementById("explorer"), catalog);
})();
"""


def explorer(app_url):
    body = f"""<style>{EXPLORER_CSS}</style><div class="wrap"><div id="explorer"></div></div>
<div class="cta"><div><b>Run the models on a real recording</b><span>The web app animates this bridge into the predicted damage state, with the true scenario beside it.</span></div>
<a class="btn btn-primary" href="{app_url}" target="_blank" rel="noreferrer">Try the app &#8599;</a></div>"""
    script = EXPLORER_JS.replace("__DATA__", safe_json({"docs": docs_payload()}))
    shell(body, script, 900)
