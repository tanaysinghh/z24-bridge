import css from './bridge.css?inline'
import { createBridge, REST } from './engine'
import type { BridgeOptions } from './engine'
import { mountExplorer } from './explorer'
import { damageFor, parseCatalog, partInfo } from './scenarios'
import type { Catalog } from './scenarios'

function injectCss() {
  if (document.getElementById('vdb-css')) return
  const style = document.createElement('style')
  style.id = 'vdb-css'
  style.textContent = css
  document.head.appendChild(style)
}

const api = {
  REST,
  parseCatalog,
  partInfo,
  damageFor,
  createBridge: (host: HTMLElement, options: BridgeOptions) => {
    injectCss()
    return createBridge(host, options)
  },
  mountExplorer: (host: HTMLElement, catalog: Catalog) => {
    injectCss()
    return mountExplorer(host, catalog)
  },
}

;(window as unknown as { VDBridge: typeof api }).VDBridge = api
