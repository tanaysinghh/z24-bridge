import * as THREE from 'three'

export const deckRegistry = {
  meshes: [] as THREE.InstancedMesh[],
  rest: new Float32Array(0),
  y: 0,
}

export type PieceState = { x0: number; x1: number; m: THREE.Matrix4; m0inv: THREE.Matrix4 }

export const collapseRegistry = {
  active: false,
  pieces: [] as PieceState[],
}

export type Obstacle = { x: number; z: number; yaw: number; l: number; w: number; h: number }

export const trafficRegistry = {
  obstacles: [] as Obstacle[],
}

export type Ripple = { x: number; z: number; t0: number; amp: number }

export const waterFx = {
  ripples: [] as Ripple[],
  time: 0,
  addRipple(x: number, z: number, amp: number) {
    waterFx.ripples.push({ x, z, t0: waterFx.time, amp })
    if (waterFx.ripples.length > 8) waterFx.ripples.shift()
  },
  clear() {
    waterFx.ripples.length = 0
  },
}

export function restMatrices() {
  const m = new THREE.Matrix4()
  for (const mesh of deckRegistry.meshes) {
    for (let i = 0; i < deckRegistry.rest.length; i++) mesh.setMatrixAt(i, m.makeTranslation(deckRegistry.rest[i], deckRegistry.y, 0))
    mesh.instanceMatrix.needsUpdate = true
  }
}
