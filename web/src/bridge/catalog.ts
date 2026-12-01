import datasetMd from '../../../docs/dataset.md?raw'
import rulMd from '../../../docs/rul_method.md?raw'
import { parseCatalog } from './scenarios'

export const catalog = parseCatalog(datasetMd, rulMd)
export const scenarioByLabel = new Map(catalog.scenarios.map((s) => [s.label, s]))

const eos = rulMd.match(/DSI\s*=\s*(\d+(?:\.\d+)?)\s+is used as the end-of-service threshold/i)
export const END_OF_SERVICE = eos ? Number(eos[1]) : Math.max(...catalog.scenarios.map((s) => s.dsi))
