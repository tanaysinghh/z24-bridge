import * as THREE from 'three'
import { DECK_D, MID, SPALL_CENTER, SUPPORTS } from './dims'

export const GU = {
  uTime: { value: 0 },
  uDsi: { value: 0 },
  uSettle: { value: 0 },
  uSlide: { value: 0 },
  uHinge: { value: 0 },
  uTendon: { value: 0 },
  uVib: { value: 0 },
  uSup: { value: new THREE.Vector4(SUPPORTS[0], SUPPORTS[1], SUPPORTS[2], SUPPORTS[3]) },
  uMid: { value: MID },
  uSpallC: { value: SPALL_CENTER },
  uSpallL: { value: 0 },
  uCrackK: { value: 0 },
  uCrackT: { value: 0 },
  uCrackH: { value: 0 },
  uBlue: { value: 0 },
  uCutX: { value: 9999 },
  uDepth: { value: DECK_D },
  uK: { value: 1 },
  uHaunch: { value: 0 },
  uHaunchLen: { value: 1 },
  uSoffitHW: { value: 2.25 },
}

const NOISE = `
uniform float uTime; uniform float uDsi; uniform float uSettle; uniform float uSlide; uniform float uHinge; uniform float uTendon; uniform float uVib;
uniform vec4 uSup; uniform float uMid; uniform float uSpallC; uniform float uSpallL; uniform float uCrackK; uniform float uCrackT; uniform float uCrackH;
uniform float uBlue; uniform float uCutX; uniform float uDepth; uniform float uK; uniform float uHaunch; uniform float uHaunchLen; uniform float uSoffitHW;
float vdHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vdNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vdHash(i), vdHash(i + vec2(1.0, 0.0)), u.x), mix(vdHash(i + vec2(0.0, 1.0)), vdHash(i + vec2(1.0, 1.0)), u.x), u.y); }
float vdFbm(vec2 p){ return 0.5 * vdNoise(p) + 0.25 * vdNoise(p * 2.03) + 0.125 * vdNoise(p * 4.11); }
`

const DISP = `
float vdDisp(float x){
  float d = 0.0;
  float k1 = smoothstep(uSup.x, uSup.y, x) * (1.0 - smoothstep(uSup.y, uSup.z, x));
  d -= uSettle * k1;
  d -= uSlide * (1.0 - smoothstep(uSup.x, uSup.y, x));
  d -= uHinge * (1.0 - smoothstep(uSup.x, uSup.x + 7.0 * uK, x));
  float m = clamp((x - uSup.y) / (uSup.z - uSup.y), 0.0, 1.0);
  d -= uTendon * 0.9 * sin(3.14159265 * m);
  float shape = sin(3.14159265 * m);
  if (x < uSup.y) shape = -0.3 * sin(3.14159265 * clamp((x - uSup.x) / (uSup.y - uSup.x), 0.0, 1.0));
  if (x > uSup.z) shape = -0.3 * sin(3.14159265 * clamp((x - uSup.z) / (uSup.w - uSup.z), 0.0, 1.0));
  d += uVib * shape;
  return d;
}
float vdHaunch(float x){
  float a = max(0.0, 1.0 - abs(x - uSup.y) / uHaunchLen);
  float b = max(0.0, 1.0 - abs(x - uSup.z) / uHaunchLen);
  return uHaunch * max(a * a, b * b);
}
`

export function dispAt(x: number) {
  const s = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const { x: x0, y: x1, z: x2, w: x3 } = GU.uSup.value
  let d = 0
  d -= GU.uSettle.value * s(x0, x1, x) * (1 - s(x1, x2, x))
  d -= GU.uSlide.value * (1 - s(x0, x1, x))
  d -= GU.uHinge.value * (1 - s(x0, x0 + 7 * GU.uK.value, x))
  const m = Math.min(1, Math.max(0, (x - x1) / (x2 - x1)))
  d -= GU.uTendon.value * 0.9 * Math.sin(Math.PI * m)
  let shape = Math.sin(Math.PI * m)
  if (x < x1) shape = -0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))))
  if (x > x2) shape = -0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - x2) / (x3 - x2))))
  d += GU.uVib.value * shape
  return d
}

export type PatchOptions = {
  instanced?: boolean
  deform?: boolean
  texScale?: number
  surface?: 'concrete' | 'asphalt' | 'asphalt4' | 'steel' | 'plain'
  restX?: number
  haunch?: boolean
}

export type Patched = THREE.MeshStandardMaterial & { userData: { hi: { value: THREE.Vector3 }; restX: { value: number }; xray: { value: number } } }

export function patch<T extends THREE.Material>(mat: T, o: PatchOptions = {}): T & Patched {
  const surface = o.surface ?? 'plain'
  const hi = { value: new THREE.Vector3(-1e5, 1e5, 0) }
  const restX = { value: o.restX ?? 0 }
  const texScale = { value: o.texScale ?? 0 }
  const xray = { value: 0 }
  mat.userData.hi = hi
  mat.userData.restX = restX
  mat.userData.xray = xray
  const defines = `${o.instanced ? '#define VD_INSTANCED\n' : ''}${o.deform ? '#define VD_DEFORM\n' : ''}${texScale.value ? '#define VD_BOXUV\n' : ''}${o.haunch ? '#define VD_HAUNCH\n' : ''}#define VD_${surface.toUpperCase()}\n`
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, GU, { uHi: hi, uRestX: restX, uTexScale: texScale, uXray: xray })
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${defines}${NOISE}${DISP}\nuniform vec3 uHi; uniform float uRestX; uniform float uTexScale; uniform float uXray;\nvarying vec3 vVd; varying vec3 vVdN;\n#ifdef VD_INSTANCED\nattribute float aRestX;\n#endif`,
      )
      .replace(
        'void main() {',
        `void main() {\n#ifdef VD_INSTANCED\n float vdRest = aRestX;\n#else\n float vdRest = uRestX;\n#endif`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n#ifdef VD_BOXUV\n vec3 vdP = vec3(position.x + vdRest, position.y, position.z) * uTexScale; vec3 vdA = abs(normal);\n vec2 vdUv = vdA.y > max(vdA.x, vdA.z) ? vdP.xz : (vdA.x > vdA.z ? vdP.zy : vdP.xy);\n#ifdef USE_MAP\n vMapUv = vdUv;\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv = vdUv;\n#endif\n#ifdef USE_ROUGHNESSMAP\n vRoughnessMapUv = vdUv;\n#endif\n#ifdef USE_AOMAP\n vAoMapUv = vdUv;\n#endif\n#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);\n float vdX = position.x + vdRest;\n#ifdef VD_DEFORM\n transformed.y += vdDisp(vdX);\n#endif\n#ifdef VD_HAUNCH\n if (position.y < 0.0) transformed.y -= vdHaunch(vdX);\n#endif\n vVd = vec3(vdX, position.y, position.z); vVdN = normal;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${defines}${NOISE}\nuniform vec3 uHi; uniform float uXray;\nvarying vec3 vVd; varying vec3 vVdN;\nfloat vdG(float x, float c, float w){ float t = (x - c) / w; return exp(-t * t); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
 vec3 vdAn = abs(vVdN);
 vec2 vdPt = vdAn.y > 0.6 ? vVd.xz : (vdAn.z > 0.6 ? vVd.xy : vVd.zy);
 float vdCrack = 0.0;
 float vdSpall = 0.0;
#if defined(VD_CONCRETE)
 float vdGrime = 0.86 + 0.14 * vdNoise(vdPt * 0.35);
 float vdStreak = smoothstep(0.62, 0.95, vdNoise(vec2(vdPt.x * 2.6, vdPt.y * 0.12))) * step(vdAn.y, 0.6);
 diffuseColor.rgb *= vdGrime * (1.0 - 0.22 * vdStreak);
 if (uDsi > 0.005) {
 float vdDens = uDsi * (0.3 + 0.7 * max(max(uCrackK * vdG(vVd.x, uSup.y, 6.0 * uK), uCrackT * vdG(vVd.x, uMid, 10.0 * uK)), uCrackH * vdG(vVd.x, uSup.x, 6.0 * uK)));
 vec2 vdPk = vdPt / sqrt(uK);
 float vdShow = smoothstep(1.0 - vdDens, 1.12 - vdDens, vdNoise(vdPt * 0.5 / uK + 7.0));
 if (vdShow > 0.001) {
 float vdN = vdFbm(vdPk * 1.25);
 float vdRidge = smoothstep(0.935, 0.985, 1.0 - abs(2.0 * vdN - 1.0));
 float vdF = fract(vVd.x * 1.35 / sqrt(uK) + vdNoise(vec2(vVd.x * 0.7, 3.1)) * 0.35 + vdNoise(vdPk * 2.0) * 0.08);
 float vdFlex = (1.0 - smoothstep(0.0, 0.03, min(vdF, 1.0 - vdF))) * step(vdAn.y, 0.6) * smoothstep(0.1, -0.5, vVd.y);
 vdCrack = max(vdRidge, vdFlex * 0.9) * vdShow;
 }
 }
 diffuseColor.rgb *= 1.0 - 0.78 * vdCrack;
 float vdSoffit = step(vVdN.y, -0.6) * step(vVd.y, -uDepth * 0.4);
 float vdEdge = abs(vVd.x - uSpallC) - 0.5 * uSpallL + (vdNoise(vVd.xz * 1.7) - 0.5) * 0.9;
 vdSpall = vdSoffit * step(0.01, uSpallL) * (1.0 - smoothstep(-0.15, 0.15, vdEdge)) * step(abs(vVd.z), uSoffitHW);
 float vdBar = 1.0 - smoothstep(0.0, 0.025, abs(fract(vVd.z / 0.16) - 0.5) - 0.44);
 vec3 vdRust = mix(vec3(0.5, 0.47, 0.43), vec3(0.55, 0.28, 0.12), vdBar * smoothstep(0.25, 0.65, vdNoise(vVd.xz * 3.0)));
 diffuseColor.rgb = mix(diffuseColor.rgb, vdRust * (0.75 + 0.35 * vdNoise(vVd.xz * 6.0)), vdSpall);
 float vdCut = step(abs(vVd.x - uCutX), 0.03) * step(0.9, vVdN.x);
 float vdHatch = step(0.5, fract((vVd.y + vVd.z) * 6.0));
 diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.2, 0.22, 0.25), vec3(0.3, 0.5, 0.58), vdHatch * 0.6), vdCut);
#endif
#if defined(VD_ASPHALT)
 float vdLaneC = step(abs(vVd.z), 0.07) * step(0.5, fract(vVd.x / 6.0));
 float vdLaneE = step(abs(abs(vVd.z) - 3.35), 0.07);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78), max(vdLaneC, vdLaneE) * 0.85);
 diffuseColor.rgb *= 0.9 + 0.1 * vdNoise(vVd.xz * 0.4);
#endif
#if defined(VD_ASPHALT4)
 float vdAz = abs(vVd.z);
 float vdC = step(abs(vdAz - 0.18), 0.07);
 float vdD = step(abs(vdAz - 3.5), 0.08) * step(0.62, fract(vVd.x / 12.0));
 float vdE = step(abs(vdAz - 6.75), 0.1);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8), max(max(vdC, vdD), vdE) * 0.85);
 diffuseColor.rgb *= 0.9 + 0.1 * vdNoise(vVd.xz * 0.3);
#endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + vdCrack * 0.3 + vdSpall * 0.2, 0.0, 1.0);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n float vdIn = step(uHi.x, vVd.x) * step(vVd.x, uHi.y);\n totalEmissiveRadiance += vec3(0.36, 0.78, 0.9) * 0.55 * uHi.z * vdIn;\n totalEmissiveRadiance += vec3(0.9, 0.32, 0.25) * 0.07 * vdCrack * uDsi;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
 if (uBlue > 0.001) {
   vec2 vdG2 = vdAn.y > 0.6 ? vVd.xz : (vdAn.z > 0.6 ? vVd.xy : vVd.zy);
   vec2 vdGf = abs(fract(vdG2) - 0.5);
   float vdGrid = 1.0 - smoothstep(0.47, 0.5, max(vdGf.x, vdGf.y));
   vec3 vdBp = vec3(0.045, 0.1, 0.17) + vec3(0.42, 0.72, 0.88) * (0.08 + 0.1 * (1.0 - vdGrid));
   gl_FragColor.rgb = mix(gl_FragColor.rgb, vdBp, uBlue);
 }
 gl_FragColor.a *= 1.0 - 0.78 * uXray;`,
      )
  }
  mat.customProgramCacheKey = () => `vd-${defines}`
  return mat as T & Patched
}

export function setXray(mat: Patched | null | undefined, v: number) {
  if (!mat) return
  mat.userData.xray.value = v
  const transparent = v > 0.001
  if (mat.transparent !== transparent) {
    mat.transparent = transparent
    mat.depthWrite = !transparent
    mat.needsUpdate = true
  }
}

export function setHighlight(mat: Patched | null | undefined, x0: number, x1: number, amount: number) {
  if (!mat) return
  mat.userData.hi.value.set(x0, x1, amount)
}

let noiseTex: THREE.CanvasTexture | null = null

export function softSprite() {
  if (noiseTex) return noiseTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const img = g.getImageData(0, 0, 128, 128)
  for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] *= 0.75 + 0.25 * Math.random()
  g.putImageData(img, 0, 0)
  noiseTex = new THREE.CanvasTexture(c)
  noiseTex.colorSpace = THREE.SRGBColorSpace
  return noiseTex
}

export const DISSOLVE = { value: 0 }

export function dissolve<T extends THREE.Material>(mat: T, key: string): T {
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, r) => {
    prev.call(mat, shader, r)
    shader.uniforms.uFade = DISSOLVE
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uFade > 0.001 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uFade) discard;')
  }
  mat.customProgramCacheKey = () => `vd-dissolve-${key}`
  return mat
}
