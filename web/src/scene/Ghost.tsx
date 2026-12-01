import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useStore } from '../state/store'
import { GU } from './materials'
import { damageParams } from './damage'

export function GhostOutline({ section, rest, y, dispK, haunch }: { section: THREE.BufferGeometry; rest: Float32Array; y: number; dispK: number; haunch: boolean }) {
  const prediction = useStore((s) => s.prediction)
  const ghost = useStore((s) => s.ghost)
  const geo = useMemo(() => {
    const edges = new THREE.EdgesGeometry(section, 25)
    const all: THREE.BufferGeometry[] = []
    for (let i = 0; i < rest.length; i++) all.push(edges.clone().translate(rest[i], y, 0))
    return mergeGeometries(all)!
  }, [section, rest, y])
  const mat = useMemo(() => {
    const m = new THREE.LineBasicMaterial({ color: '#4cc39a', transparent: true, opacity: 0.6, depthTest: false })
    const u = { uS: { value: 0 }, uT: { value: 0 }, uH: { value: 0 }, uL: { value: 0 }, uY: { value: y } }
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, GU, u)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uSup; uniform float uK; uniform float uHaunch; uniform float uHaunchLen; uniform float uS; uniform float uT; uniform float uH; uniform float uL; uniform float uY;`)
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
 float x = position.x;
 float k1 = smoothstep(uSup.x, uSup.y, x) * (1.0 - smoothstep(uSup.y, uSup.z, x));
 float m = clamp((x - uSup.y) / (uSup.z - uSup.y), 0.0, 1.0);
 transformed.y += -uS * k1 - uL * (1.0 - smoothstep(uSup.x, uSup.y, x)) - uH * (1.0 - smoothstep(uSup.x, uSup.x + 7.0 * uK, x)) - uT * 0.9 * sin(3.14159265 * m);
 ${haunch ? 'float ha = max(0.0, 1.0 - abs(x - uSup.y) / uHaunchLen); float hb = max(0.0, 1.0 - abs(x - uSup.z) / uHaunchLen); if (position.y < uY - 0.01) transformed.y -= uHaunch * max(ha * ha, hb * hb);' : ''}`,
        )
    }
    m.customProgramCacheKey = () => `vd-ghost-${haunch ? 1 : 0}`
    m.userData.u = u
    return m
  }, [y, haunch])
  const truth = prediction?.truth
  const show = ghost && !!truth && truth.label !== prediction?.prediction.label
  useEffect(() => {
    if (!truth) return
    const d = damageParams(truth.label, truth.defined_dsi)
    const u = mat.userData.u
    u.uS.value = d.settleM * dispK
    u.uT.value = d.tendonLoss * dispK
    u.uH.value = d.hingeGap * dispK
    u.uL.value = d.slideM * dispK
  }, [truth, mat, dispK])
  return <lineSegments geometry={geo} material={mat} visible={show} renderOrder={10} raycast={() => null} />
}
