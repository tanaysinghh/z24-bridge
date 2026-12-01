export const TABS = [
  ['overview', 'Overview'],
  ['dataset', 'Dataset'],
  ['pipeline', 'Pipeline'],
  ['base', 'Base models'],
  ['ensemble', 'Ensemble'],
  ['hierarchical', 'Hierarchical'],
  ['v2', 'Accuracy v2'],
  ['rul', 'Severity & RUL'],
  ['decisions', 'Decisions'],
  ['roadmap', 'Roadmap'],
  ['team', 'Team'],
] as const
export type TabId = (typeof TABS)[number][0]
