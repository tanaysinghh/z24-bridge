import { useSyncExternalStore } from 'react'
import type { V3 } from '../state/store'

export type LabelTone = 'name' | 'dim' | 'part' | 'sound' | 'warning' | 'critical' | 'truth'
export type LabelSpec = { id: string; text: string; sub?: string; pos: V3; priority: number; tone: LabelTone; group: 'dim' | 'part' | 'overlay'; reveal?: number }

const owners = new Map<string, LabelSpec[]>()
const listeners = new Set<() => void>()
let snapshot: LabelSpec[] = []

function emit() {
  snapshot = [...owners.values()].flat()
  listeners.forEach((l) => l())
}

export function setLabels(owner: string, list: LabelSpec[]) {
  owners.set(owner, list)
  emit()
}

export function clearLabels(owner: string) {
  if (!owners.has(owner)) return
  owners.delete(owner)
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useLabelSpecs() {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
}
