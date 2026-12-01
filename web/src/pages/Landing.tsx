import { ArrowRight } from 'lucide-react'
import { R } from '../data/results'
import { navigate } from '../router'

const f1 = (x: number) => x.toFixed(1)

function initials(n: string) {
  const p = n.split(' ')
  return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : n.slice(0, 2)).toUpperCase()
}

export function Landing() {
  const scenarios = R.shortNames.length
  const chance = 100 / scenarios
  const exact = 100 * R.v2.test.segment
  const group = 100 * R.v2.hierarchy.stage1
  const rho = R.v2.rul.spearman_rho
  const groups = Object.keys(R.hierarchical.groups).length
  const recordings = R.splitCounts.train.reduce((a, _, c) => a + R.splitCounts.train[c] + R.splitCounts.val[c] + R.splitCounts.test[c], 0)
  const facts = [
    { v: String(scenarios), k: 'Damage scenarios', n: `From the Z24 progressive damage tests, ${recordings.toLocaleString('en-GB')} recordings` },
    { v: `${f1(exact)}%`, k: 'Exact scenario identified', n: `On test setups never used for training, ${(exact / chance).toFixed(1)}× chance` },
    { v: `${f1(group)}%`, k: 'Damage group identified', n: `${groups} groups, hierarchical first stage` },
    { v: `ρ ${rho.toFixed(2)}`, k: 'Severity ordering', n: 'Spearman correlation of predicted severity on test data' },
  ]
  return (
    <main id="main" className="landing">
      <section className="land-hero" aria-labelledby="land-title">
        <div className="land-bg" aria-hidden="true">
          <img src="/landing.jpg" alt="" fetchPriority="high" decoding="async" />
        </div>
        <div className="land-inner">
          <span className="sc land-kicker">Z24 bridge · vibration-based damage diagnosis</span>
          <h1 id="land-title">VibraDiagnose</h1>
          <p className="land-sub">Damage identification, severity and remaining-life estimation for a real concrete bridge, read from how it vibrates.</p>
          <a className="btn btn-primary btn-lg" href="/dashboard" onClick={(e) => (e.preventDefault(), navigate('/dashboard'))}>
            Explore the results <ArrowRight size={18} />
          </a>
        </div>
      </section>
      <section className="land-section" aria-labelledby="about-h">
        <div className="land-about">
          <span className="sc">About</span>
          <h2 id="about-h">From accelerometer traces to a damage diagnosis</h2>
          <p>
            The Z24 bridge in Switzerland was damaged on purpose in {scenarios} controlled steps before demolition, with accelerometers recording each state. VibraDiagnose trains three deep-learning model families on those recordings, combines them in an ensemble, and maps each prediction to a damage severity index, a maintenance tier and a model-based remaining-life estimate.
          </p>
        </div>
        <ul className="land-facts" aria-label="Headline results">
          {facts.map((f) => (
            <li key={f.k}>
              <span className="num land-fact-v">{f.v}</span>
              <span className="land-fact-k">{f.k}</span>
              <span className="land-fact-n">{f.n}</span>
            </li>
          ))}
        </ul>
        <p className="land-src">Numbers read at build time from docs/results and deploy/artifacts.</p>
      </section>
      <section className="land-section" aria-labelledby="team-h">
        <span className="sc">Team</span>
        <h2 id="team-h">Who built it</h2>
        <ul className="land-team">
          {R.team.map((m) => (
            <li key={m.name} className="panel card">
              <span className="land-avatar" aria-hidden="true">
                {initials(m.name)}
              </span>
              <b>{m.name}</b>
              <span className="land-mods">
                {m.modules.map((t) => (
                  <span key={t} className="chip">
                    {t}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <footer className="land-foot">The 3D bridge and its damage are illustrative visualisations, not structural simulations. DSI 1 marks end of service in the degradation model, not a predicted collapse.</footer>
    </main>
  )
}
