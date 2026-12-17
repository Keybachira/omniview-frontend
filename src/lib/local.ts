import type { LocalAnalysisSummary, LocalProject, ProjectAnalysis } from './types'

export const STAGE_LABEL: Record<string, string> = {
  pending: 'Em espera',
  structure: '1/6 · Estrutura e ficheiros',
  stack: '2/6 · Stack e dependências',
  docs_scripts: '3/6 · Documentação e scripts',
  tests_build: '4/6 · Testes e build',
  git: '5/6 · Git',
  risks: '6/6 · Riscos e sugestões',
  report: 'A finalizar relatório',
  done: 'Concluída',
  error: 'Erro',
}

export const ANALYSIS_COLOR: Record<string, string> = {
  pending: '#7b869a', running: '#4cc9f0', done: '#d4ff3f', error: '#fb7185',
}

export const ANALYSIS_LABEL: Record<string, string> = {
  pending: 'Por analisar', running: 'A analisar', done: 'Analisada', error: 'Erro na análise',
}

export const SEVERITY_COLOR: Record<string, string> = { warning: '#fbbf24', info: '#4cc9f0', critical: '#fb7185' }
export const SEVERITY_LABEL: Record<string, string> = { warning: 'Atenção', info: 'Info', critical: 'Crítico' }

export const CHANGE_COLOR: Record<string, string> = { added: '#d4ff3f', modified: '#4cc9f0', removed: '#fb7185' }
export const CHANGE_LABEL: Record<string, string> = { added: 'Adicionado', modified: 'Modificado', removed: 'Removido' }

export const KIND_LABEL: Record<string, string> = {
  architecture: 'Diagrama de arquitetura',
  modules: 'Diagrama de módulos',
  dependencies: 'Mapa de dependências',
  roadmap: 'Roadmap',
  implementation: 'Plano de implementação',
  features: 'Mapa de funcionalidades',
  flowchart: 'Fluxograma',
}

export const DIAGRAM_ICON: Record<string, string> = {
  architecture: 'A', modules: 'M', dependencies: 'D', roadmap: 'R', implementation: 'P', features: 'F', flowchart: '⇄',
}

export function analysisOf(p: LocalProject | null | undefined): LocalAnalysisSummary | null {
  return p?.analysis || null
}

export function progressOf(a: ProjectAnalysis | LocalAnalysisSummary | null | undefined): number {
  return Math.max(0, Math.min(100, Number(a?.progress || 0)))
}

export function fmtBytes(n: number | null | undefined): string {
  if (!n) return '0 B'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-PT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function fmtAgo(days: number | null | undefined): string {
  if (days == null) return 'sem atividade registada'
  if (days === 0) return 'hoje'
  if (days === 1) return 'há 1 dia'
  return `há ${days} dias`
}

export function shortPath(path: string, max = 48): string {
  if (path.length <= max) return path
  return `…${path.slice(-(max - 1))}`
}
