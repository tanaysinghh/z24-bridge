import { ArrowRight, ExternalLink } from 'lucide-react'
import { Results } from '../sections/Results'
import type { TabId } from '../tabs'
import { navigate } from '../router'
import { REPO_URL } from '../api'

function OpenApp({ size = 'lg' }: { size?: 'lg' | 'md' }) {
  return (
    <a className={`btn btn-primary${size === 'lg' ? ' btn-lg' : ''}`} href="/app" onClick={(e) => (e.preventDefault(), navigate('/app'))}>
      Open the app <ArrowRight size={18} />
    </a>
  )
}

export default function Dashboard({ tab, setTab }: { tab: TabId; setTab: (t: TabId) => void }) {
  return (
    <main id="main" className="page-dash">
      <header className="dash-head">
        <div>
          <span className="sc">Results dashboard</span>
          <h1>How well VibraDiagnose identifies damage on the Z24 bridge</h1>
          <p>Metric cards, model comparison, baseline against accuracy-v2, per-class recall and confusion matrices. Every number is read from the committed result files at build time.</p>
        </div>
        <div className="dash-cta">
          <OpenApp />
          <span>Run recordings on the interactive 3D bridge</span>
        </div>
      </header>
      <Results tab={tab} setTab={setTab} head={false} />
      <section className="dash-end" aria-labelledby="dash-end-h">
        <div className="dash-end-card panel">
          <img src="/hero-still.jpg" alt="The Z24 bridge rendered in the app at dusk" loading="lazy" width="640" height="360" />
          <div>
            <span className="sc">Next</span>
            <h2 id="dash-end-h">Run a recording on the bridge</h2>
            <p>Pick a held-out test recording or upload your own. The app plays the predicted damage on a 3D model of the Z24, then marks the affected elements.</p>
            <OpenApp size="md" />
          </div>
        </div>
      </section>
      <footer className="footer">
        <div className="footer-in">
          <a href="/docs" target="_blank" rel="noreferrer">
            API documentation <ExternalLink size={12} />
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            Source repository <ExternalLink size={12} />
          </a>
          <p>Numbers come from the committed result files. The 3D visuals in the app are illustrative, not structural simulations.</p>
        </div>
      </footer>
    </main>
  )
}
