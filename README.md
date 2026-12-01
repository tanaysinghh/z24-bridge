# VibraDiagnose

AI-assisted structural health monitoring of the Z24 bridge (KU Leuven Progressive Damage Tests). VibraDiagnose identifies which of the 17 Z24 damage scenarios an accelerometer recording comes from, names the damage group, and turns the prediction into a Damage Severity Index, a model-based remaining-useful-life estimate with a 90% interval, and a maintenance action.

| | |
|---|---|
| Landing page | https://vibradiagnose.vercel.app |
| Results dashboard | https://vibradiagnose.vercel.app/dashboard |
| Interactive 3D app (run recordings) | https://vibradiagnose.vercel.app/app |
| API (same origin) | https://vibradiagnose.vercel.app/health ([interactive docs](https://vibradiagnose.vercel.app/docs)) |

## Results

| Metric, test setups 8-9 | baseline-v1 | **accuracy-v2 (deployed)** |
|---|---|---|
| 17 classes, per 60 s recording | 47.6 +- 2.6 % | **54.7 %** |
| 17 classes, per 20 s window | 38.9 +- 1.4 % | **48.9 %** |
| Damage group, hierarchical Stage 1 (5 classes) | 52.4 +- 2.1 % | 66.2 % |
| Hierarchical end to end, 17 classes | 28.6 +- 2.4 % | 43.5 % |
| Relaxed: within adjacent severity (not 17-class accuracy) | 56.6 +- 3.3 % | 65.6 % |
| Severity ordering, Spearman rho (predicted vs defined DSI) | 0.66 | 0.86 |

Every number is on **test setups 8-9, which were never used to tune, select, calibrate or fit anything**. baseline-v1 (git tag `baseline-v1`) is the mean +- std of three single-seed ensembles trained on setups 1-6. accuracy-v2 averages the three seeds inside each model, was chosen on validation setup 7 only and was refitted on setups 1-7 with frozen settings before one test evaluation. Its test gain comes from the extra training setup: trained on setups 1-6 only, the same ensemble scores below baseline-v1 on test, so seed averaging helped on validation only. New features did not help either: Welch log-PSD classifiers and spectral CNN branches were tested and did not improve the ensemble on validation (`docs/experiments.md`, `docs/results/v2_comparison.md`). Chance is 5.9% for 17 classes and 20% for 5 groups. The full table of every model and method is in [`docs/final_results.md`](docs/final_results.md), headline figures for slides in [`docs/presentation_numbers.md`](docs/presentation_numbers.md).

## Architecture

```mermaid
flowchart LR
    A["Z24 recording<br/>reference sensors 22-26<br/>100 Hz"] --> B["Preprocessing<br/>0.5-30 Hz band-pass<br/>20 s windows, z-score"]
    B --> C1[WaveNet]
    B --> C2[InceptionTime]
    B --> C3[MiniRocket]
    C1 & C2 & C3 --> D["Validation-weighted ensemble<br/>each model averaged over 3 seeds,<br/>refitted on setups 1-7"]
    B --> H1["Hierarchical Stage 1<br/>damage group"]
    H1 --> H2["Stage 2 specialist<br/>exact scenario"]
    D --> E["17-class probabilities"]
    E --> F["Damage Severity Index<br/>distribution"]
    F --> G["Monte Carlo RUL<br/>90% interval"]
    G --> I["Severity tier and<br/>maintenance action"]
```

```mermaid
flowchart LR
    U[Browser] --> W["web service<br/>landing, results dashboard,<br/>React + Three.js 3D app"]
    U -->|"same origin /api, /health"| API["api service<br/>FastAPI Vercel function<br/>onnxruntime + numpy"]
    API --> ART["deploy/artifacts<br/>24 ONNX networks, 3 MiniRocket models,<br/>ensemble weights, 34 test samples"]
    R["docs/results/*.json"] -->|"read at build time"| W
```

Training runs on PyTorch (GPU). For deployment every network is exported to ONNX and MiniRocket is re-implemented in numpy (bit-identical to sktime), so the API needs neither PyTorch nor the dataset.

## Repository layout

| Path | Contents |
|---|---|
| `src/preprocessing` | Channel analysis and selection, band-pass, windowing, setup-based split |
| `src/models` | WaveNet, MiniRocket, InceptionTime |
| `src/train` | Training scripts, Part 1 experiments, summaries |
| `src/ensemble/stack.py` | Simple, validation-weighted and stacking ensembles |
| `src/hierarchy/evaluate.py` | Hierarchical classifier evaluation |
| `src/rul.py`, `src/rul_evaluate.py` | Damage Severity Index, RUL model, ordering validation |
| `src/export/build_artifacts.py` | Builds `deploy/artifacts` (ONNX, weights, samples, metrics) |
| `api/` | FastAPI service, inference engine, tests |
| `web/` | React web application: 3D console (`web/src/scene`), diagnosis, results explorer |
| `dashboard/` | Retired Streamlit dashboard (superseded by the results explorer, kept unchanged) |
| `vercel.json` | Vercel Services: the `web` and `api` services and their routes |
| `docs/` | Dataset, experiments, results, decisions, RUL method, literature review |
| `scripts/` | Experiment queues |
| `data/`, `models/` | Dataset and checkpoints, not tracked |

## Setup

```bash
python -m venv .venv
.venv/Scripts/activate
pip install -r requirements.txt
python -c "from huggingface_hub import snapshot_download; snapshot_download(repo_id='thanglexuan/Z24-dataset-processed', repo_type='dataset', local_dir='./data/z24')"
```

`requirements.txt` pulls CUDA PyTorch wheels; any recent PyTorch works on CPU too, only slower.

## Reproduce the pipeline

```bash
python -m src.preprocessing.pipeline
python -m src.preprocessing.pipeline --channels 22 23 24 25 26

python -m src.train.minirocket_experiments
bash scripts/run_queue.sh scripts/round1.txt 1
bash scripts/run_queue.sh scripts/round2.txt 1
python -m src.train.experiments_report

bash scripts/minirocket_final.sh
bash scripts/run_queue.sh scripts/final.txt 1
python -m src.train.final_summary
python -m src.ensemble.stack
python -m src.hierarchy.evaluate
python -m src.rul_evaluate
python -m src.export.build_artifacts
python -m src.export.deployment_check

python -m src.train.spectral_classifiers --kind lr --screen
python -m src.train.spectral_classifiers --kind hgb --screen
bash scripts/run_sequential.sh scripts/v2_screen.txt scripts/v2_seeds.txt
python -m src.ensemble.v2 select
python -m src.hierarchy.v2 select
bash scripts/run_sequential.sh scripts/v2_refit.txt scripts/v2_hier_refit.txt
python -m src.ensemble.v2 final
python -m src.hierarchy.v2 final
python -m src.ensemble.v2 baseline
python -m src.train.v2_report
python -m src.export.build_artifacts
python -m src.export.deployment_check
```

`scripts/final.txt` holds the final base models (3 seeds, test evaluated), the out-of-fold models for stacking and the hierarchical models. The Review 2 scripts (`python -m src.train.train_wavenet` and so on, single channel) still work and are the documented baseline.

## Run the app locally

```bash
cd api
pip install -r requirements-dev.txt
uvicorn main:app --reload --port 8000
python -m pytest

cd ../web
npm install
npm run dev
```

The Vite dev server proxies `/api`, `/health` and `/docs` to `http://127.0.0.1:8000` (override with `VD_API_PROXY`), so the app always calls the API on its own origin, as it does on Vercel. `VITE_API_BASE` can point a build at another API origin.

Routes: `/` landing page, `/dashboard` results dashboard, `/app` interactive 3D app (`/app?scene=crossing` opens the illustrative river crossing). The 3D scenes live in `web/src/scene/` (React Three Fiber); the diagnosis sequence controller is `web/src/diagnosis.ts` and the overlay rule `web/src/overlay/mapping.ts`, parsed from `docs/diagnostic_mapping.md`. Scenario names, DSIs, tiers, the end-of-service threshold, spans and the tendon count are parsed from `docs/dataset.md` and `docs/rul_method.md`; the dashboard reads `docs/results` at build time through `web/plugins/results.ts`. The multi-channel signal viewer reads `web/public/samples/signals/`, exported from `deploy/artifacts/samples.npz` by `python scripts/export_web_signals.py`. `?motion=reduce` forces the reduced-motion path and `?nogl` the WebGL fallback. Design decisions are in `docs/decisions.md` (sections "Interface overhaul", "Single Vercel product" and "Revision round"), asset licences in `docs/asset_licenses.md`.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Status, number of loaded models, artifact version |
| GET | `/api/meta` | Classes, groups, DSI values, tiers, RUL parameters, input requirements |
| GET | `/api/samples` | The 34 built-in test recordings (setups 8 and 9) with the evaluation pipeline's expected prediction |
| GET | `/api/samples/{id}/prediction` | Full diagnosis of a built-in recording, with ground truth |
| POST | `/api/predict` | Multipart upload: `file` (.npy, .csv or .mat, max 10 MB) and optional `fs` in Hz |
| GET | `/api/metrics` | Final metrics copied from `docs/results` |

Uploads should contain the five Z24 reference sensors (channels 22-26, in that order) or all 27 channels. A file with only channel 22 runs a reduced single-sensor mode (the ensemble's channel-22 InceptionTime alone, no hierarchy; the response has `"mode": "single"` and a warning). Signals go as rows or columns, at least 20 s long and at most 600 s. A CSV may start with a time column, from which the sampling rate is inferred; other rates are resampled to 100 Hz. Invalid input returns HTTP 422 with a readable `detail` and a machine-readable `code` (`unsupported_type`, `too_short`, `bad_channels`, `non_finite`, ...).

A prediction returns the ensemble class probabilities, each base model's vote and whether it agrees, the hierarchical result (group, then scenario), the DSI with its 90% interval, the RUL median and 90% interval, the severity tier and recommended action, per-window decisions, the band-passed signal and its spectrum.

## Deployment

| Component | Host | Configuration |
|---|---|---|
| Web app | Vercel project `vibradiagnose`, service `web` (root `web/`, Vite) | none; the app calls the API on its own origin |
| API | Same Vercel project, service `api` (root `api/`, FastAPI, Python 3.12, `maxDuration` 120 s) | build copies `deploy/artifacts` into the function with `scripts/bundle_artifacts.py` |

One Vercel project serves both, defined in `vercel.json` (Vercel Services): `/api/*`, `/health`, `/docs` and `/openapi.json` go to the API, everything else to the web app. It redeploys on every push to `main`. Measured on Vercel: cold `/health` about 4 s, a diagnosis 5-7 s, peak memory 370 MB, unzipped function 272 MB (`docs/decisions.md`, W1-W5). The API needs neither PyTorch nor the dataset and no database is used. `render.yaml` still describes the former Render service, which can run the same code unchanged.

## Limitations

- **Remaining useful life is not validated.** Z24 has no lifespan ground truth. RUL is a model-based prognostic estimate from the defined severity ordering and an assumed degradation law (`docs/rul_method.md`). Only the ordering of the predicted severity index is validated.
- **Validation did not always predict test.** Multi-sensor input and a higher learning rate raised WaveNet's validation accuracy clearly, but the final multi-sensor WaveNet scores below the Review 2 single-sensor WaveNet on the test setups. The configuration was fixed before the test run and was not changed afterwards (`docs/decisions.md`, E9); both numbers are reported.
- **Stacking underperformed simple averaging.** The logistic-regression meta-learner, fitted on out-of-fold predictions, was worse than averaging on validation and on test, A plausible reason: the out-of-fold models trained without setups 5-6 were much weaker than the other folds (WaveNet 33% vs 65-68% validation window accuracy), so the meta-learner learned its weights from unrepresentative predictions. It is reported, not deployed.
- **The hierarchy does not beat the flat ensemble.** Its dedicated Stage 1 is less accurate on the test setups than the damage group implied by the flat ensemble, and a wrong Stage 1 decision cannot be repaired by Stage 2. The Tendon specialist (5 neighbouring stages of anchor and tendon damage) is the weakest part. The app shows the hierarchical result next to the flat ensemble and says when they disagree.
- **One bridge, few setups.** All data come from a single structure. Validation is a single setup and test two setups, so differences of a few points are within noise.
- **Known confusions.** Neighbouring stages of the same damage type (2 vs 4 ruptured tendons, 2 vs 4 failed anchor heads, 12 vs 24 m² spalling) are often confused, and the first reference measurement is frequently predicted as late tendon damage, most likely because of temperature effects that are not compensated.
- **Inferred metadata.** The mirror of the dataset has no channel locations or scenario names; both were inferred and are documented in `docs/dataset.md`.
- **Reference sensors required.** The full model needs the five fixed reference sensors 22-26 of the Z24 layout. Channel 22 alone runs the single-sensor fallback, which is less accurate (its test score is in `docs/results/v2_comparison.md`).
- **Upload size.** Vercel accepts request bodies up to 4.5 MB, below the API's own 10 MB limit; larger CSVs should be saved as .npy or shortened. The app checks this before uploading.
- **First request after a pause.** A new serverless instance needs a few seconds to start, and the first diagnosis on it also loads the networks it needs.
- **The 3D bridge is illustrative.** Geometry beyond the spans and tendon count (skew, widths, depths, clearance) is assumed, displacements are exaggerated, and the collapse is a choreographed physics illustration of the end-of-service threshold, not a structural simulation (`docs/decisions.md`, W7-W9). The river crossing is a generic bridge driven by the same scenario logic, not a model of the Z24 (W22).
- **The diagnostic overlay does not localise damage.** The models classify a whole recording. The coloured elements after a diagnosis are inferred from the predicted damage types and their probabilities with the rule in `docs/diagnostic_mapping.md`, not measured from the sensors.
- **Validation is one setup.** All v2 choices rest on setup 7 alone, and its scores use weights fitted on it, so validation figures are optimistic; only the test columns are a fair estimate.

## Documentation

| Document | Contents |
|---|---|
| [`docs/dataset.md`](docs/dataset.md) | Dataset verification, channel selection, preprocessing, split |
| [`docs/experiments.md`](docs/experiments.md) | Part 1 experiment log |
| [`docs/final_results.md`](docs/final_results.md) | Consolidated results of every model and method |
| [`docs/presentation_numbers.md`](docs/presentation_numbers.md) | Final headline numbers |
| [`docs/results/v2_comparison.md`](docs/results/v2_comparison.md) | baseline-v1 versus accuracy-v2 on every metric, per-class recall, confusion matrix |
| [`docs/rul_method.md`](docs/rul_method.md) | DSI, RUL model, tiers, validation and limitations |
| [`docs/diagnostic_mapping.md`](docs/diagnostic_mapping.md) | Rule behind the diagnostic overlay: elements per damage type, weights and status thresholds |
| [`docs/decisions.md`](docs/decisions.md) | Decisions taken during the final phase |
| [`docs/results_review2.md`](docs/results_review2.md) | Review 2 baseline results |
| [`docs/literature_review.md`](docs/literature_review.md) | Background and references |
