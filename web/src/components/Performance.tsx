import type { Metrics } from '../api'
import { Big, Card, Label, Note, Skeleton } from './ui'

const p1 = (x?: number) => (x === undefined || x === null ? 'n/a' : `${(100 * x).toFixed(1)}%`)

export function Performance({ metrics, error }: { metrics: Metrics | null; error: string | null }) {
  if (error) return <p className="text-warn">{error}</p>
  if (!metrics) return <Skeleton className="h-64" />
  const h = metrics.headline
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card accent>
          <Label>Deployed ensemble · 17 classes</Label>
          <Big tone="accent">{p1(h.ensemble_test_segment_acc)}</Big>
          <Note>
            per 60 s test recording ({p1(h.ensemble_test_window_acc)} per 20 s window), chance is 5.9%; baseline-v1 was {p1(h.baseline_v1_test_segment_acc)}
          </Note>
        </Card>
        <Card>
          <Label>Damage group, Stage 1</Label>
          <Big>{p1(h.stage1_test_segment_acc)}</Big>
          <Note>5 groups on test recordings, chance is 20%; the flat ensemble's implied group is right for {p1(h.flat_group_test_segment_acc)}</Note>
        </Card>
        <Card>
          <Label>Severity ordering</Label>
          <Big>{h.spearman_rho_test.toFixed(2)}</Big>
          <Note>
            Spearman correlation of predicted vs defined DSI on test recordings; {p1(h.adjacent_test_segment_acc)} of recordings are within one adjacent severity stage (a relaxed metric)
          </Note>
        </Card>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-right text-[0.97rem]">
            <thead>
              <tr className="border-b border-line text-xs font-semibold text-muted">
                <th className="py-2 text-left font-semibold">Method</th>
                <th className="py-2 font-semibold">Validation, recording</th>
                <th className="py-2 font-semibold">Test, window</th>
                <th className="py-2 font-semibold">Test, recording</th>
              </tr>
            </thead>
            <tbody>
              {metrics.rows.map((row) => (
                <tr key={row.name} className={`border-b border-line last:border-0 ${row.deployed ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                  <td className="py-3 text-left">
                    {row.name}
                    {row.deployed && <span className="ml-2 rounded border border-[#c9dbea] px-1.5 py-0.5 text-[0.7rem] font-semibold text-accent">DEPLOYED</span>}
                    {row.kind === 'baseline-v1' && <span className="ml-2 text-xs font-normal text-faint">mean of three single-seed runs</span>}
                  </td>
                  <td className="tnum py-3">{p1(row.val_segment_acc)}</td>
                  <td className="tnum py-3">{p1(row.test_window_acc)}</td>
                  <td className="tnum py-3">{p1(row.test_segment_acc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note>
          Train on setups 1-6, choose on setup 7, test on setups 8-9. Every choice used setup 7 only; the deployed models were then refitted on setups 1-7 with frozen settings and evaluated once on the test setups. Validation figures use weights fitted on setup 7, so they are optimistic. Numbers come from the committed result files ({metrics.source}), generated {metrics.generated}.
        </Note>
      </Card>
    </div>
  )
}
