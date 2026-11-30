import datasetMd from '../../../docs/dataset.md?raw'
import rulMd from '../../../docs/rul_method.md?raw'
import { parseCatalog, partInfo } from './scenarios'

export const catalog = parseCatalog(datasetMd, rulMd)
export const parts = partInfo(catalog)
