import datasetMd from '../../../docs/dataset.md?raw'
import rulMd from '../../../docs/rul_method.md?raw'
import { parseCatalog } from './scenarios'

export const catalog = parseCatalog(datasetMd, rulMd)
export const scenarioByLabel = new Map(catalog.scenarios.map((s) => [s.label, s]))
