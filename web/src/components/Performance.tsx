import { RotateCcw } from 'lucide-react'
import type { Metrics } from '../api'
import { Big, Card, CountUp, Label, Note, Skeleton } from './ui'

const p1 = (x?: number) => (x === undefined || x === null ? 'n/a' : `${(100 * x).toFixed(1)}%`)

export function Performance({ metrics, error, onRetry }: { metrics: Metrics | null; error: string | null; onRetry: () => void }) {
  if (error)
    return (
      <div role="alert" className="card flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-semibold text-ink">Results could not be loaded</div>
          <p className="mt-1 text-muted">{error}</p>
        </div>
        <button type="button" onClick={onRetry} className="btn btn-ghost min-h-11 px-4">
          <RotateCcw size={16} aria-hidden="true" /> Try again
        </button>
      </div>
    )
  if (!metrics)
    return (
      <div className="space-y-4" aria-label="Loading results" aria-busy="true">
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
        <Skeleton className="h-72" />
      </div>
    )
  const h = metrics.headline
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card accent className="enter">
          <Label>Deployed ensemble · 17 classes</Label>
          <Big tone="accent" size="xl">
            <CountUp value={h.ensemble_test_segment_acc} scale={100} digits={1} suffix="%" />
          </Big>
          <Note>
            per 60 s test recording ({p1(h.ensemble_test_window_acc)} per 20 s window), chance is 5.9%; baseline-v1 was {p1(h.baseline_v1_test_segment_acc)}
          </Note>
        </Card>
        <Card className="enter enter-delay-1">
          <Label>Damage group, Stage 1</Label>
          <Big size="xl">
            <CountUp value={h.stage1_test_segment_acc} scale={100} digits={1} suffix="%" />
          </Big>
          <Note>5 groups on test recordings, chance is 20%; the flat ensemble's implied group is right for {p1(h.flat_group_test_segment_acc)}</Note>
        </Card>
        <Card className="enter enter-delay-2">
          <Label>Severity ordering</Label>
          <Big size="xl">
            <CountUp value={h.spearman_rho_test} digits={2} />
          </Big>
          <Note>Spearman correlation of predicted vs defined DSI on test recordings; {p1(h.adjacent_test_segment_acc)} of recordings are within one adjacent severity stage (a relaxed metric)</Note>
        </Card>
      </div>
      <Card>
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[36rem] text-right text-[0.97rem]">
            <caption className="sr-only">Accuracy of every method on validation and test recordings</caption>
            <thead>
              <tr className="border-b border-line text-[0.8rem] font-semibold uppercase tracking-[0.05em] text-muted">
                <th scope="col" className="py-3 text-left font-semibold">
                  Method
                </th>
                <th scope="col" className="py-3 font-semibold">
                  Validation, recording
                </th>
                <th scope="col" className="py-3 font-semibold">
                  Test, window
                </th>
                <th scope="col" className="py-3 font-semibold">
                  Test, recording
                </th>
              </tr>
            </thead>
            <tbody>
              {metrics.rows.map((row) => (
                <tr key={row.name} className={`border-b border-line transition-colors duration-150 last:border-0 hover:bg-surface-2 ${row.deployed ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                  <th scope="row" className="py-3.5 pr-3 text-left font-[inherit]">
                    {row.name}
                    {row.deployed && <span className="ml-2 rounded border border-accent-line bg-accent-soft px-1.5 py-0.5 align-middle text-[0.68rem] font-semibold tracking-[0.04em] text-accent-strong">DEPLOYED</span>}
                    {row.kind === 'baseline-v1' && <span className="ml-2 text-[0.8rem] font-normal text-faint">mean of three single-seed runs</span>}
                  </th>
                  <td className="tnum py-3.5 font-mono text-[0.92rem]">{p1(row.val_segment_acc)}</td>
                  <td className="tnum py-3.5 font-mono text-[0.92rem]">{p1(row.test_window_acc)}</td>
                  <td className="tnum py-3.5 font-mono text-[0.92rem]">{p1(row.test_segment_acc)}</td>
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
