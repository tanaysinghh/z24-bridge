import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const ID = 'virtual:vd-results'
const RESOLVED = '\0' + ID

const read = (rel: string) => readFileSync(ROOT + rel, 'utf-8')
const json = (rel: string) => JSON.parse(read(rel))
const FILES = [
  'docs/dataset.md',
  'docs/literature_review.md',
  'docs/results/final_models.json',
  'docs/results/ensemble.json',
  'docs/results/hierarchical.json',
  'docs/results/rul.json',
  'docs/results/v2/comparison.json',
  'docs/results/wavenet.json',
  'docs/results/experiments_tables.md',
  'deploy/artifacts/metrics.json',
  'dashboard/team.json',
]

type Pair = [number, number]
type Dict = Record<string, any>

function datasetFacts(md: string, lit: string) {
  const grab = (re: RegExp) => md.match(re)
  const built = grab(/built\s+(\d{4})/i)?.[1]
  const where = grab(/between\s+([A-Za-zäöüÄÖÜ]+)\s+and\s+([A-Za-zäöüÄÖÜ]+)/)
  const length = grab(/(\d+(?:\.\d+)?)\s*m long/)?.[1]
  const spans = grab(/spans of\s+(\d+)\s*m\s*\+\s*(\d+)\s*m\s*\+\s*(\d+)\s*m/)
  const shape = grab(/`\((\d+),\s*(\d+),\s*(\d+)\)`/)
  const raw = grab(/\((\d+) scenarios,\s*(\d+) setups,\s*(\d+) channels,\s*(\d+) samples\)/)
  const fs = grab(/\*\*fs = (\d+) Hz\*\*/)?.[1]
  const year = lit.match(/Progressive Damage Tests \(PDT\)\*\*\s*\(([^)]*?)(\d{4})\)/)?.[2] ?? null
  return {
    built: built ? Number(built) : null,
    place: where ? `${where[1]}–${where[2]}` : null,
    lengthM: length ? Number(length) : null,
    spansM: spans ? [Number(spans[1]), Number(spans[2]), Number(spans[3])] : [],
    recordings: shape ? Number(shape[1]) : null,
    channels: shape ? Number(shape[2]) : null,
    samplesPerRecording: shape ? Number(shape[3]) : null,
    scenarios: raw ? Number(raw[1]) : null,
    setups: raw ? Number(raw[2]) : null,
    fs: fs ? Number(fs) : null,
    campaignYear: year ? Number(year) : null,
  }
}

function preprocessing(md: string) {
  const row = (name: string) => {
    const line = md.split(/\r?\n/).find((l) => l.startsWith(`| ${name} |`))
    return line ? line.split('|').map((c) => c.trim()).filter(Boolean) : []
  }
  const band = row('Band-pass')[2]?.match(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?) Hz/)
  const order = row('Band-pass')[2]?.match(/order (\d+)/)
  const win = row('Window length')[2]?.match(/(\d+) \((\d+) s\)/)
  const stride = row('Window stride')[2]?.match(/(\d+) \((\d+) ?%/)
  const split = ['Train', 'Validation', 'Test'].map((n) => {
    const r = row(n)
    return { name: n, setups: r[1] ?? '', segments: Number(r[2]), windows: Number(r[3]) }
  })
  return {
    bandLow: band ? Number(band[1]) : null,
    bandHigh: band ? Number(band[2]) : null,
    order: order ? Number(order[1]) : null,
    windowSamples: win ? Number(win[1]) : null,
    windowSeconds: win ? Number(win[2]) : null,
    strideSamples: stride ? Number(stride[1]) : null,
    overlapPct: stride ? Number(stride[2]) : null,
    split,
  }
}

function tables(md: string) {
  const out: { title: string; header: string[]; rows: string[][] }[] = []
  let title = ''
  let block: string[] = []
  const flush = () => {
    if (block.length > 2) {
      const cells = block.map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))
      out.push({ title, header: cells[0], rows: cells.slice(2) })
    }
    block = []
  }
  for (const line of md.split(/\r?\n/)) {
    if (line.startsWith('#')) {
      flush()
      title = line.replace(/^#+\s*/, '')
    } else if (line.trim().startsWith('|')) block.push(line)
    else flush()
  }
  flush()
  return out
}

function splitCounts(wavenet: Dict) {
  const counts: Record<string, number[]> = {}
  for (const split of ['train', 'val', 'test']) counts[split] = (wavenet.results[split].confusion_segment as number[][]).map((row) => row.reduce((a, b) => a + b, 0))
  return counts
}

function build() {
  const final = json('docs/results/final_models.json')
  const ens = json('docs/results/ensemble.json')
  const hier = json('docs/results/hierarchical.json')
  const rul = json('docs/results/rul.json')
  const cmp = json('docs/results/v2/comparison.json')
  const wavenet = json('docs/results/wavenet.json')
  const metrics = json('deploy/artifacts/metrics.json')
  const team = json('dashboard/team.json')
  const arch = ['wavenet', 'inceptiontime', 'minirocket']
  const methods = ['simple_average', 'val_weighted_average', 'stacking']
  const pick = (s: Dict) => ({
    test_segment_acc: s.test_segment_acc as Pair,
    test_window_acc: s.test_window_acc as Pair,
    val_segment_acc: s.val_segment_acc as Pair,
  })
  const b = cmp.baseline_v1
  const v = cmp.v2
  const s42 = rul.per_seed['42'].test
  return {
    sources: FILES,
    shortNames: Object.keys(rul.dsi_mapping) as string[],
    classNames: final.class_names as string[],
    dataset: datasetFacts(read('docs/dataset.md'), read('docs/literature_review.md')),
    prep: preprocessing(read('docs/dataset.md')),
    splitCounts: splitCounts(wavenet),
    headline: metrics.headline,
    metricsVersion: metrics.version,
    metricsGenerated: metrics.generated,
    metricsRows: metrics.rows,
    final: {
      seeds: final.seeds,
      models: Object.fromEntries(
        arch.map((k) => [
          k,
          {
            name: final.models[k].name,
            parameters: final.models[k].parameters,
            inChannels: final.models[k].in_channels,
            recall: final.models[k].test_recall_segment_seed42 as number[],
            summary: pick(final.summary[k]),
            review2: pick(final.review2_baseline[k]),
          },
        ]),
      ),
    },
    ensemble: {
      primary: ens.primary_method as string,
      nOof: ens.n_oof_windows as number,
      metaC: ens.meta_c as number,
      summary: Object.fromEntries([...arch, ...methods].map((k) => [k, pick(ens.summary[k])])),
      confusion: ens.per_seed['42'].test[ens.primary_method].confusion_segment as number[][],
    },
    hierarchical: {
      flatMethod: hier.flat_method as string,
      groups: hier.groups as Record<string, number[]>,
      summary: Object.fromEntries(Object.entries(hier.summary as Dict).map(([k, s]) => [k, pick(s)])),
      stage2: Object.fromEntries(Object.entries(hier.stage2_summary as Dict).map(([g, s]) => [g, { test_segment_acc: s.test_segment_acc as Pair }])),
      comparison: hier.comparison_text as string,
    },
    v2: {
      members: v.members as string[],
      screened: Object.fromEntries(Object.entries(v.screened_members as Dict).map(([k, d]) => [k, { name: d.name as string, valWindow: d.val.window_acc as number }])),
      test: {
        segment: v.flat.test_refit.segment_acc,
        window: v.flat.test_refit.window_acc,
        group: v.flat.test_refit.group_segment_acc,
        adjacent: v.flat.test_refit.adjacent_segment_acc,
        recall: v.flat.test_refit.recall_segment as number[],
        confusion: v.flat.test_refit.confusion_segment as number[][],
      },
      test16: {
        segment: v.flat.test_setups_1_6.segment_acc,
        window: v.flat.test_setups_1_6.window_acc,
        group: v.flat.test_setups_1_6.group_segment_acc,
        adjacent: v.flat.test_setups_1_6.adjacent_segment_acc,
      },
      hierarchy: {
        stage1: v.hierarchy.test_refit.stage1.segment_acc,
        endToEnd: v.hierarchy.test_refit.end_to_end.segment_acc,
        stage1_16: v.hierarchy.test_setups_1_6.stage1.segment_acc,
        endToEnd_16: v.hierarchy.test_setups_1_6.end_to_end.segment_acc,
      },
      rul: v.rul.test_refit,
      fallback: v.fallback ? { model: v.fallback.model, segment: v.fallback.test_refit.segment_acc } : null,
    },
    baseline: {
      segment: b.flat.test.segment_acc as Pair,
      window: b.flat.test.window_acc as Pair,
      group: b.flat.test.group_segment_acc as Pair,
      adjacent: b.flat.test.adjacent_segment_acc as Pair,
      recall: b.flat.test.recall_segment_seed42 as number[],
      stage1: b.hierarchy.stage1_segment_acc.test as Pair,
      endToEnd: b.hierarchy.end_to_end_segment_acc.test as Pair,
    },
    rul: {
      note: rul.note as string,
      summary: rul.summary as Record<string, Pair>,
      model: rul.rul_model,
      tiers: rul.tiers,
      dsi: Object.values(rul.dsi_mapping) as number[],
      perClass: Object.fromEntries(Object.entries(s42.per_class as Dict).map(([c, d]) => [c, { mean: d.mean_pred_dsi as number, sd: d.sd_pred_dsi as number }])),
      byClass: Object.fromEntries(Object.entries(rul.test_rul_by_true_class_seed42 as Dict).map(([c, d]) => [c, { median: d.median_rul_years as number, lower: d.median_lower as number, upper: d.median_upper as number }])),
    },
    experiments: tables(read('docs/results/experiments_tables.md')),
    team: team as { name: string; modules: string[] }[],
  }
}

export function resultsPlugin(): Plugin {
  return {
    name: 'vd-results',
    resolveId(id) {
      return id === ID ? RESOLVED : null
    },
    load(id) {
      if (id !== RESOLVED) return null
      for (const f of FILES) this.addWatchFile(ROOT + f)
      return `export default ${JSON.stringify(build())}`
    },
  }
}
