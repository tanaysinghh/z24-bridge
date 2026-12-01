# Third-party assets

Every texture and environment map used by the 3D bridge in the web app (`web/public/assets/`) is listed here. All of them are released under **CC0 1.0 Universal (public domain dedication)**, so no attribution is legally required; authors are credited anyway.

| File in `web/public/assets/` | Source asset | Author(s) | Source URL | Licence | What was changed |
|---|---|---|---|---|---|
| `tex/concrete_diff.jpg`, `tex/concrete_nor.jpg`, `tex/concrete_arm.jpg` | Concrete Wall 008 (1k: diffuse, OpenGL normal, AO/roughness/metal) | Dario Barresi (processing), Charlotte Baglioni (photography) | https://polyhaven.com/a/concrete_wall_008 | CC0 1.0 | Re-encoded as progressive JPEG (diffuse q78, normal q86), ARM downscaled to 512 px (q82), metadata stripped |
| `tex/asphalt_diff.jpg`, `tex/asphalt_nor.jpg`, `tex/asphalt_arm.jpg` | Asphalt 02 (1k) | Rob Tuytel | https://polyhaven.com/a/asphalt_02 | CC0 1.0 | Same re-encoding as above |
| `tex/ground_diff.jpg`, `tex/ground_nor.jpg`, `tex/ground_arm.jpg` | Aerial Grass Rock (1k) | Rob Tuytel | https://polyhaven.com/a/aerial_grass_rock | CC0 1.0 | Same re-encoding as above |
| `hdri/sky_1k.hdr` | Kloofendal 48d Partly Cloudy (Pure Sky), 1k HDR | Greg Zaal (original), Jarod Guest (sky edits) | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | CC0 1.0 | Unchanged, renamed |

Licence text: https://creativecommons.org/publicdomain/zero/1.0/ and Poly Haven's licence page https://polyhaven.com/license.

Files were downloaded from `https://dl.polyhaven.org/file/ph-assets/...` on 2026-12-01 and processed with Pillow. KTX2 was not used because no Basis/KTX encoder is installed in this environment; the JPEGs are 1.4 MB in total and load lazily with the 3D bundle.

## Generated in the app (no third-party source)

- Crack masks, stains, weathering streaks, the survey grid, dust and debris are generated procedurally in shaders or canvas at runtime.
- The bridge, terrain, A1 highway and vehicles are modelled in code (`web/src/scene/`) from the dimensions in `docs/dataset.md` plus the assumptions logged in `docs/decisions.md`.
- `web/public/hero-still.jpg` (WebGL fallback and dashboard preview) and `web/public/landing.jpg` (landing page background) are frames rendered from this app's own 3D scene.
- The river crossing scene (bridge, banks, water surface, foam, ripples, splashes and deck lighting) is modelled and shaded in code (`web/src/scene/Crossing.tsx`, `web/src/scene/CrossingEnv.tsx`). It reuses the CC0 textures listed above and adds no new third-party asset.

## Fonts and icons

| Asset | Licence | Source |
|---|---|---|
| IBM Plex Sans, IBM Plex Mono | SIL Open Font License 1.1 | Google Fonts |
| Lucide icons (`lucide-react`) | ISC | https://lucide.dev |
