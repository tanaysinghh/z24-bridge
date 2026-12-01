import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useStore } from '../state/store'
import type { Quality } from '../state/store'

export function Effects({ quality }: { quality: Quality }) {
  const view = useStore((s) => s.view)
  const blueprint = useStore((s) => s.blueprint)
  if (quality === 'low') return null
  const high = quality === 'high'
  const cinematic = high && !blueprint && (view === 'tour' || view === 'focus' || view === 'under')
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {high && !blueprint ? <N8AO halfRes aoRadius={2.2} intensity={1.6} distanceFalloff={0.6} quality="performance" /> : <></>}
      <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={blueprint ? 0.25 : 0.55} radius={0.7} />
      {cinematic ? <DepthOfField focusDistance={0.012} focalLength={0.03} bokehScale={2.2} /> : <></>}
      <Vignette offset={0.32} darkness={blueprint ? 0.4 : 0.62} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {high ? <SMAA /> : <></>}
    </EffectComposer>
  )
}
