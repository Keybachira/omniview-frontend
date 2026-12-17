import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, Check, CheckCircle2, Clock, Code, Compass, ExternalLink, FileText, GitBranch, Info, Layers, Loader2,
  Plus, RefreshCw, Search, ShieldCheck, Sparkles, Trash2, Wrench, X,
} from 'lucide-react'
import { api, fmtDate } from '../lib/api'
import type { LocalChange, LocalDetail, LocalProject, LocalReport, CanvasPlan, Board } from '../lib/types'
import { useUI } from '../lib/store'
import {
  ANALYSIS_COLOR, ANALYSIS_LABEL, CHANGE_COLOR, CHANGE_LABEL, DIAGRAM_ICON, KIND_LABEL, SEVERITY_COLOR, SEVERITY_LABEL,
  STAGE_LABEL, fmtAgo, fmtBytes, fmtDateTime, progressOf,
} from '../lib/local'
import { Badge, Btn, Empty, Modal, Panel, PriorityBadge, Progress, StatusBadge } from '../components/ui'

type Tab = 'report' | 'structure' | 'changes' | 'canvas'

const DIAGRAM_DESC: Record<string, string> = {
  architecture: 'Aplicação, módulos e estado de qualidade ligados por relações.',
  modules: 'Módulos/pastas principais do projeto.',
  dependencies: 'Dependências declaradas por ecossistema (produção vs desenvolvimento).',
  roadmap: 'Milestones/tarefas com data ou fases inferidas das sugestões.',
  implementation: 'Plano em 3 fases a partir dos problemas e sugestões da análise.',
  features: 'Mapa de funcionalidades inferido de scripts, módulos e dados de gestão.',
  flowchart: 'Fluxo inferido: entrada → scripts/módulos → testes → Git.',
}

export default function Explorer() {
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const dataRev = useUI((s) => s.dataRev)
  const bumpData = useUI((s) => s.bumpData)
  const [params, setParams] = useSearchParams()
  const [projects, setProjects] = useState<LocalProject[]>([])
  const [q, setQ] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(Number(params.get('id')) || null)
  const [detail, setDetail] = useState<LocalDetail | null>(null)
  const [tab, setTab] = useState<Tab>('report')
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ board: Board; plan: CanvasPlan } | null>(null)
  const [applying, setApplying] = useState(false)

  const loadList = useCallback(async () => {
    try {
      const list = await api.localProjects({ include_ignored: false })
      setProjects(list)
      setSelectedId((cur) => {
        if (cur && list.some((p) => p.id === cur)) return cur
        const preferred = list.find((p) => p.imported_project_id && p.analysis_status === 'done') || list.find((p) => p.analysis_status === 'done') || list[0]
        return preferred ? preferred.id : null
      })
    } catch (e) { notify('Erro ao carregar projetos', (e as Error).message, 'error') }
  }, [notify])

  const loadDetail = useCallback(async (id: number, silent = false) => {
    try {
      const d = await api.localProject(id)
      setDetail((prev) => (prev && prev.id === id && silent && JSON.stringify(prev.analysis) === JSON.stringify(d.analysis) ? prev : d))
    } catch (e) { if (!silent) notify('Erro ao carregar detalhe', (e as Error).message, 'error') }
  }, [notify])

  useEffect(() => { loadList() }, [loadList, dataRev])
  useEffect(() => {
    if (selectedId) { setDetail(null); setPreview(null); loadDetail(selectedId) }
  }, [selectedId, loadDetail])

  useEffect(() => {
    const idParam = Number(params.get('id')) || null
    if (idParam && idParam !== selectedId) setSelectedId(idParam)
  }, [params])

  const running = detail?.analysis?.status === 'running' || detail?.analysis_status === 'running'
  useEffect(() => {
    if (!selectedId || !running) return
    const t = setInterval(async () => {
      await loadDetail(selectedId, true)
      await loadList()
    }, 1200)
    return () => clearInterval(t)
  }, [running, selectedId, loadDetail, loadList])

  const select = (id: number) => {
    setSelectedId(id)
    setTab('report')
    setParams({ id: String(id) }, { replace: true })
  }

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return projects
    return projects.filter((p) => [p.name, p.path, p.app_type, ...p.frameworks, ...p.languages].join(' ').toLowerCase().includes(n))
  }, [projects, q])

  const runAnalysis = async () => {
    if (!detail || busy) return
    setBusy('analyze')
    try {
      if (detail.imported_project_id) await api.refreshLocal(detail.id)
      else await api.analyzeLocal(detail.id)
      notify('Análise iniciada', 'As etapas aparecem nesta página.', 'info')
      await loadDetail(detail.id, true); await loadList()
    } catch (e) { notify('Erro', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const doImport = async () => {
    if (!detail || busy) return
    setBusy('import')
    try {
      await api.importLocal([detail.id], true)
      notify('Projeto importado', `${detail.name} — projeto de gestão e canvas criados. Análise inicial em curso.`, 'success')
      bumpData(); await loadDetail(detail.id, true); await loadList()
    } catch (e) { notify('Erro ao importar', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const syncNow = async () => {
    if (!detail || busy) return
    setBusy('sync')
    try {
      const r = await api.syncLocal(detail.id)
      notify(r.initialized ? 'Snapshot inicial criado' : 'Sincronização concluída',
        r.initialized ? `${r.snapshot_files} ficheiro(s) indexados para comparar alterações.` : `+${r.added} adicionado(s), ~${r.modified} modificado(s), -${r.removed} removido(s).`,
        'success')
      await loadDetail(detail.id, true); await loadList()
    } catch (e) { notify('Erro na sincronização', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const clearChanges = async () => {
    if (!detail) return
    try {
      const r = await api.clearLocalChanges(detail.id)
      notify('Histórico limpo', `${r.removed} alteração(ões) removida(s) do histórico.`, 'info')
      await loadDetail(detail.id, true); await loadList()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const openCanvasPlan = async (kind: string) => {
    if (!detail) return
    setBusy(`plan-${kind}`)
    try {
      const r = await api.localCanvasPlan(detail.id, kind)
      setPreview(r)
    } catch (e) { notify('Não foi possível gerar o diagrama', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const approvePlan = async () => {
    if (!preview || applying) return
    setApplying(true)
    try {
      await api.applyPlan(preview.board.id, preview.plan)
      notify('Diagrama criado no canvas', preview.plan.summary, 'success')
      const boardId = preview.board.id
      setPreview(null); bumpData()
      nav(`/canvas?board=${boardId}`)
    } catch (e) { notify('Falha ao aplicar', (e as Error).message, 'error') } finally { setApplying(false) }
  }

  const rep = detail?.analysis?.status === 'done' ? (detail.analysis.report as LocalReport) : null
  const changes = detail?.changes || []

  return (
    <div className="h-full flex min-h-0">
      {/* Left: project list */}
      <aside className="w-[286px] shrink-0 border-r border-ink-700 bg-ink-900/50 flex flex-col min-h-0">
        <div className="p-4 border-b border-ink-700">
          <div className="flex items-center gap-2 mb-1">
            <Compass size={16} className="text-acid" />
            <h1 className="text-sm font-semibold tracking-wide">Project Explorer</h1>
          </div>
          <p className="text-[11px] text-ink-500 leading-snug mb-3">Análise técnica, estrutura, alterações e canvas de cada projeto local.</p>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar projetos…"
              className="w-full bg-ink-950 border border-ink-700 pl-8 pr-2.5 py-1.5 text-xs outline-none focus:border-acid placeholder:text-ink-500" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 && <div className="p-3 text-[11px] text-ink-500">Nenhum projeto local. Ligue uma pasta em <b>Local Projects</b>.</div>}
          {filtered.map((p) => {
            const active = p.id === selectedId
            return (
              <button key={p.id} onClick={() => select(p.id)}
                className={`w-full text-left px-3 py-2.5 border-l-2 transition-colors cursor-pointer ${active ? 'border-acid bg-ink-800' : 'border-transparent hover:bg-ink-850'}`}>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-medium truncate flex-1 ${active ? 'text-ink-100' : 'text-ink-300'}`}>{p.name}</span>
                  <Badge color={ANALYSIS_COLOR[p.analysis_status] || '#7b869a'}>{ANALYSIS_LABEL[p.analysis_status] || p.analysis_status}</Badge>
                </div>
                <div className="text-[10px] text-ink-500 mt-0.5 truncate">{p.app_type || 'tipo n/d'}{p.imported_project_id ? ' · importado' : ''}</div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {p.frameworks.slice(0, 3).map((f) => <span key={f} className="font-mono text-[9px] px-1 border border-ink-700 text-ink-400">{f}</span>)}
                  {p.analysis?.issue_count ? <span className="font-mono text-[9px] px-1 border border-amber/40 text-amber">{p.analysis.issue_count} problema(s)</span> : null}
                </div>
              </button>
            )
          })}
        </div>
      </aside>

      {/* Right: detail */}
      <div className="flex-1 min-w-0 overflow-y-auto p-5">
        {!detail && selectedId && <div className="text-xs text-ink-400 p-4">A carregar projeto…</div>}
        {!selectedId && !detail && (
          <Panel className="mt-10"><Empty title="Escolha um projeto local" hint="Conecte uma pasta e analise os projetos em Local Projects para começar." icon={<Compass size={28} />} /></Panel>
        )}
        {detail && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight">{detail.name}</h1>
                  {detail.app_type && <Badge color="#4cc9f0">{detail.app_type}</Badge>}
                  {detail.is_monorepo && <Badge color="#a78bfa"><Layers size={9} /> monorepo · {detail.modules.length} módulo(s)</Badge>}
                  {detail.imported_project_id ? <Badge color="#d4ff3f">importado · projeto #{detail.imported_project_id}</Badge> : <Badge color="#fbbf24">só descoberto</Badge>}
                  {!detail.exists && <Badge color="#fb7185">pasta ausente</Badge>}
                </div>
                <div className="font-mono text-[11px] text-ink-500 mt-1 break-all">{detail.path}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {detail.imported_project_id ? (
                  <Btn onClick={() => nav(`/projects/${detail.imported_project_id}`)} className="text-[11px]"><ExternalLink size={12} /> Abrir projeto</Btn>
                ) : (
                  <Btn variant="primary" onClick={doImport} disabled={!!busy || !detail.exists} className="text-[11px]">{busy === 'import' ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Importar para gestão</Btn>
                )}
                <Btn onClick={runAnalysis} disabled={!!busy || running || !detail.exists} className="text-[11px]">
                  {busy === 'analyze' || running ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Atualizar análise
                </Btn>
                <Btn onClick={syncNow} disabled={!!busy || !detail.exists} className="text-[11px]">{busy === 'sync' ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Sincronizar ficheiros</Btn>
              </div>
            </div>

            {detail.project && (
              <div className="brutal bg-ink-900 px-3 py-2.5 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                <span className="mono-label">Dimensão Gestão</span>
                <StatusBadge s={detail.project.status} /><PriorityBadge p={detail.project.priority} />
                <span className="text-ink-400">{detail.project.task_done}/{detail.project.task_total} tarefas</span>
                {(detail.project.task_overdue || 0) > 0 && <span className="text-rose">{detail.project.task_overdue} em atraso</span>}
                <span className="text-ink-400">prazo {fmtDate(detail.project.due_date)}</span>
                {detail.project.task_total === 0 && <span className="text-ink-500">sem tarefas ainda — crie tarefas no projeto para ligar planeamento e código.</span>}
              </div>
            )}

            {(!detail.analysis || detail.analysis.status === 'pending' || detail.analysis.status === 'running') && (
              <Panel title="Análise técnica em curso" className="mb-4">
                <div className="p-4 space-y-2">
                  <div className="flex justify-between text-[11px] text-ink-300">
                    <span>{STAGE_LABEL[detail.analysis?.stage || 'structure'] || 'A preparar análise…'}</span>
                    <span className="font-mono">{progressOf(detail.analysis)}%</span>
                  </div>
                  <Progress value={progressOf(detail.analysis)} color="#4cc9f0" height={6} />
                  <p className="text-[11px] text-ink-500">A análise lê apenas metadados e manifestos do projeto. Nenhum script ou build é executado.</p>
                </div>
              </Panel>
            )}

            {detail.analysis?.status === 'error' && (
              <div className="mb-4 p-3 border border-[#5b2530] bg-[#2a1116] text-rose text-xs flex items-start gap-2">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <div className="flex-1">A análise falhou: {detail.analysis.error || 'erro desconhecido'}.</div>
                <Btn variant="outline" onClick={runAnalysis} className="text-[11px]">Tentar novamente</Btn>
              </div>
            )}

            {rep && (
              <>
                <div className="flex flex-wrap gap-1 border-b border-ink-700 mb-4">
                  {([
                    { k: 'report', l: 'Relatório técnico', i: FileText },
                    { k: 'structure', l: 'Estrutura', i: Layers },
                    { k: 'changes', l: `Alterações (${changes.length})`, i: ActivityIcon },
                    { k: 'canvas', l: 'Canvas & diagramas', i: Sparkles },
                  ] as const).map((t) => (
                    <button key={t.k} onClick={() => setTab(t.k)}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs border-b-2 -mb-px cursor-pointer transition-colors ${tab === t.k ? 'border-acid text-acid' : 'border-transparent text-ink-400 hover:text-ink-200'}`}>
                      <t.i size={13} /> {t.l}
                    </button>
                  ))}
                </div>

                {tab === 'report' && <ReportView detail={detail} rep={rep} />}
                {tab === 'structure' && <StructureView detail={detail} rep={rep} />}
                {tab === 'changes' && <ChangesView detail={detail} changes={changes} onSync={syncNow} onClear={clearChanges} busy={busy === 'sync'} />}
                {tab === 'canvas' && (
                  <div>
                    <div className="text-[11px] text-ink-400 mb-3 leading-relaxed">
                      Gere elementos visuais a partir da análise real deste projeto. Cada diagrama é mostrado como <b>pré-visualização</b> e só é adicionado ao canvas depois de aprovar. Os elementos ficam ligados ao projeto (<span className="font-mono">localProjectId</span>).
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {Object.keys(KIND_LABEL).map((kind) => (
                        <div key={kind} className="brutal bg-ink-900 p-3.5 flex items-start gap-3">
                          <div className="w-9 h-9 bg-ink-800 border border-ink-600 flex items-center justify-center font-mono text-acid text-sm shrink-0">{DIAGRAM_ICON[kind]}</div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-ink-100">{KIND_LABEL[kind]}</div>
                            <div className="text-[11px] text-ink-400 mt-0.5 leading-snug">{DIAGRAM_DESC[kind]}</div>
                            <Btn variant="primary" className="mt-2 text-[11px]" onClick={() => openCanvasPlan(kind)} disabled={!!busy}>
                              {busy === `plan-${kind}` ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Pré-visualizar
                            </Btn>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <Modal open={!!preview} onClose={() => setPreview(null)} title="Pré-visualização do diagrama — aprovação necessária" width={680}>
        {preview && (
          <div className="space-y-3">
            <div className="flex items-start gap-2">
              <Sparkles size={15} className="text-acid mt-0.5 shrink-0" />
              <div>
                <div className="text-sm text-ink-100">{preview.plan.summary}</div>
                <div className="text-[11px] text-ink-500 mt-0.5">Board de destino: <b className="text-ink-300">{preview.board.name}</b> (#{preview.board.id})</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] font-mono text-ink-400">
              <span className="border border-ink-700 px-1.5 py-0.5">+{preview.plan.creates.length} elemento(s)</span>
              <span className="border border-ink-700 px-1.5 py-0.5">→ {preview.plan.edges.length} ligação(ões)</span>
              <span className="border border-ink-700 px-1.5 py-0.5">tipo: {preview.plan.kind}</span>
            </div>
            {preview.plan.notes && <div className="text-[11px] text-ink-400 border border-ink-700 bg-ink-950 p-2">{preview.plan.notes}</div>}
            <div className="border border-ink-700 bg-ink-950 p-2.5 max-h-[200px] overflow-y-auto">
              <div className="mono-label mb-1.5">Elementos que serão criados</div>
              <div className="space-y-1">
                {preview.plan.creates.slice(0, 14).map((n) => (
                  <div key={n.id} className="flex items-start gap-2 text-[11px]">
                    <span className="font-mono text-[9px] text-ink-500 uppercase w-[52px] shrink-0 mt-0.5">{n.type}</span>
                    <span className="text-ink-300 whitespace-pre-line line-clamp-2">{String((n.data as Record<string, unknown>).text ?? (n.data as Record<string, unknown>).title ?? '')}</span>
                  </div>
                ))}
                {preview.plan.creates.length > 14 && <div className="text-[10px] text-ink-500">… e mais {preview.plan.creates.length - 14} elemento(s).</div>}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Btn variant="ghost" onClick={() => setPreview(null)}><X size={13} /> Cancelar</Btn>
              <Btn variant="primary" onClick={approvePlan} disabled={applying}><Check size={13} /> {applying ? 'A aplicar…' : 'Aprovar e adicionar ao canvas'}</Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

function ActivityIcon({ size = 13 }: { size?: number }) {
  return <Clock size={size} />
}

function ReportView({ detail, rep }: { detail: LocalDetail; rep: LocalReport }) {
  const [showAllDeps, setShowAllDeps] = useState(false)
  return (
    <div className="space-y-3">
      <Panel title="Resumo factual" action={<Badge color="#4cc9f0">FACTO</Badge>}>
        <div className="p-4 space-y-2">
          <p className="text-xs text-ink-200 leading-relaxed">{rep.summary}</p>
          {rep.facts?.description && <p className="text-[11.5px] text-ink-400 leading-relaxed">{rep.facts.description}</p>}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {rep.stack.languages.map((l) => <Badge key={l.name} color="#a8b2c4">{l.name}{l.files ? ` · ${l.files}` : ''}</Badge>)}
            {rep.stack.frameworks.map((f) => <Badge key={f} color="#d4ff3f">{f}</Badge>)}
            {rep.stack.technologies.filter((t) => !rep.stack.frameworks.includes(t)).map((t) => <Badge key={t} color="#4cc9f0">{t}</Badge>)}
          </div>
          <div className="text-[10px] text-ink-500 pt-1">Análise gerada em {fmtDateTime(rep.generated_at)} · dados de {detail.path}</div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <Panel title="Arquitetura identificada" action={<Badge color="#a78bfa">INFERÊNCIA · confiança {rep.architecture.confidence}</Badge>}>
          <div className="p-4 space-y-2">
            <div className="text-sm text-ink-100 font-medium">{rep.architecture.pattern}</div>
            <div className="text-[11px] text-ink-400">{rep.architecture.note}</div>
            {rep.architecture.evidence.length > 0 && (
              <div className="text-[11px] text-ink-300">
                <span className="mono-label block mb-1">Evidências</span>
                <ul className="space-y-0.5">{rep.architecture.evidence.map((e, i) => <li key={i}>• {e}</li>)}</ul>
              </div>
            )}
            {rep.modules.length > 0 && (
              <div className="pt-1">
                <span className="mono-label block mb-1">Módulos / pastas principais</span>
                <div className="flex flex-wrap gap-1.5">
                  {rep.modules.map((m) => <Badge key={m.path + m.name} color={m.kind === 'workspace' ? '#a78bfa' : '#a8b2c4'}>{m.name}{m.files ? ` · ${m.files}` : ''}</Badge>)}
                </div>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Documentação e scripts" action={<Badge color="#4cc9f0">FACTO</Badge>}>
          <div className="p-4 space-y-3">
            <div>
              <div className="mono-label mb-1">Documentação</div>
              {rep.docs.readme_present ? (
                <>
                  <div className="text-xs text-ink-100">README: <span className="font-mono text-[11px] text-ink-300">{rep.docs.readme_path}</span></div>
                  <p className="text-[11px] text-ink-400 mt-1 line-clamp-3">{rep.docs.readme_excerpt}</p>
                </>
              ) : <div className="text-[11px] text-amber">Sem README.md na raiz.</div>}
              {rep.docs.documents.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">{rep.docs.documents.slice(0, 10).map((d) => <Badge key={d.path} color="#7b869a">{d.path}</Badge>)}</div>
              )}
            </div>
            <div>
              <div className="mono-label mb-1">Scripts disponíveis ({rep.scripts.items.length})</div>
              {rep.scripts.items.length === 0 ? <div className="text-[11px] text-ink-500">Nenhum script declarado.</div> : (
                <div className="space-y-1 max-h-[140px] overflow-y-auto">
                  {rep.scripts.items.slice(0, 20).map((s, i) => (
                    <div key={i} className="flex items-start gap-2 text-[11px] bg-ink-950 border border-ink-800 px-2 py-1">
                      <span className="font-mono text-acid shrink-0">{s.name}</span>
                      <span className="font-mono text-ink-400 truncate flex-1" title={s.command}>{s.command}</span>
                      <span className="text-[9px] text-ink-600 shrink-0">{s.source}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-ink-500 mt-1.5">{rep.scripts.note}</div>
            </div>
          </div>
        </Panel>

        <Panel title="Testes e build" action={<Badge color={rep.tests.has_tests ? '#d4ff3f' : '#fbbf24'}>{rep.tests.has_tests ? 'Com testes' : 'Sem testes'}</Badge>}>
          <div className="p-4 space-y-3">
            <div>
              <div className="mono-label mb-1">Testes identificados</div>
              <div className="text-xs text-ink-100">{rep.tests.test_files_count} ficheiro(s) de teste {rep.tests.frameworks.length ? `· ${rep.tests.frameworks.join(', ')}` : ''}</div>
              {rep.tests.examples.length > 0 && <div className="flex flex-wrap gap-1 mt-1.5">{rep.tests.examples.slice(0, 10).map((e) => <Badge key={e} color="#7b869a">{e}</Badge>)}</div>}
              <div className="text-[10px] text-ink-500 mt-1.5">{rep.tests.note}</div>
            </div>
            <div>
              <div className="mono-label mb-1">Configuração de build</div>
              <div className="flex flex-wrap gap-1">
                {rep.build.tools.length === 0 ? <span className="text-[11px] text-ink-500">Nenhuma ferramenta de build explícita detetada.</span> : rep.build.tools.map((t) => <Badge key={t} color="#a78bfa">{t}</Badge>)}
              </div>
              {rep.build.scripts.length > 0 && (
                <div className="mt-1.5 space-y-1">{rep.build.scripts.slice(0, 6).map((s, i) => <div key={i} className="text-[11px] text-ink-300"><span className="font-mono text-acid">{s.name}</span> <span className="font-mono text-ink-500">{s.command}</span></div>)}</div>
              )}
              <div className="text-[10px] text-ink-500 mt-1.5">{rep.build.note}</div>
            </div>
          </div>
        </Panel>

        <Panel title="Estado do Git" action={<Badge color={rep.git.present ? '#d4ff3f' : '#7b869a'}>{rep.git.present ? 'Repositório presente' : 'Sem Git'}</Badge>}>
          <div className="p-4">
            {rep.git.present ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                <div><div className="mono-label">Branch atual</div><div className="font-mono text-ink-100 mt-0.5 flex items-center gap-1"><GitBranch size={11} /> {rep.git.branch || 'n/d'}</div></div>
                <div><div className="mono-label">Último commit</div><div className="text-ink-200 mt-0.5">{fmtDateTime(rep.git.last_commit_at)}</div></div>
                <div><div className="mono-label">Mensagem</div><div className="text-ink-300 mt-0.5 truncate" title={rep.git.last_commit_msg}>{rep.git.last_commit_msg || '—'}</div></div>
                <div><div className="mono-label">Alterações locais</div><div className="font-mono text-ink-200 mt-0.5">{rep.git.dirty_count != null ? `${rep.git.dirty_count} ficheiro(s)` : 'n/d'}</div></div>
                <div><div className="mono-label">Commits</div><div className="font-mono text-ink-200 mt-0.5">{rep.git.commit_count ?? 'n/d'}</div></div>
                <div className="col-span-2 text-[10px] text-ink-500">Leitura apenas (GIT_OPTIONAL_LOCKS=0). Nenhuma alteração foi feita ao repositório.</div>
              </div>
            ) : <div className="text-[11px] text-ink-400">A pasta não contém um repositório Git. O histórico de alterações é acompanhado pelo OMNIVIEW através de hashes dos ficheiros.</div>}
          </div>
        </Panel>
      </div>

      <Panel title={`Dependências (${rep.dependencies.total})`} action={<Badge color="#4cc9f0">FACTO</Badge>}>
        <div className="p-4">
          {rep.dependencies.by_ecosystem.length === 0 ? <div className="text-[11px] text-ink-500">Nenhuma dependência declarada nos manifestos.</div> : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {rep.dependencies.by_ecosystem.map((g) => (
                <div key={g.ecosystem} className="border border-ink-700 bg-ink-850 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-ink-100">{g.ecosystem}</span>
                    <span className="font-mono text-[10px] text-ink-400">{g.prod} prod · {g.dev} dev</span>
                  </div>
                  <div className="space-y-1 max-h-[190px] overflow-y-auto">
                    {g.items.slice(0, showAllDeps ? g.items.length : 8).map((d) => (
                      <div key={d.name + d.version} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-ink-300 truncate">{d.name}</span>
                        <span className="font-mono text-[9.5px] text-ink-500 shrink-0">{d.version} {d.dev ? '· dev' : ''}</span>
                      </div>
                    ))}
                    {g.items.length > 8 && <div className="text-[10px] text-ink-500">… {g.items.length - 8} mais</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {rep.dependencies.total > 24 && <button onClick={() => setShowAllDeps((v) => !v)} className="mt-2 text-[11px] text-acid hover:underline cursor-pointer">{showAllDeps ? 'Mostrar menos' : 'Mostrar todas as dependências listadas'}</button>}
          <div className="text-[10px] text-ink-500 mt-2">Listadas até 80 por ecossistema. Nada foi instalado.</div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <Panel title={`Problemas estruturais identificados (${rep.issues.length})`} action={<Badge color="#4cc9f0">FACTO</Badge>}>
          <div className="p-3 space-y-2">
            {rep.issues.length === 0 && <div className="flex items-center gap-2 text-xs text-ink-300 p-2"><CheckCircle2 size={14} className="text-acid" /> Nenhum problema estrutural detetado pelas regras atuais.</div>}
            {rep.issues.map((it, i) => (
              <div key={i} className="flex gap-2 p-2.5 bg-ink-850 border border-ink-700">
                <span className="w-1 self-stretch shrink-0" style={{ background: SEVERITY_COLOR[it.severity] || '#7b869a' }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-ink-100 font-medium">{it.title}</span>
                    <Badge color={SEVERITY_COLOR[it.severity] || '#7b869a'}>{SEVERITY_LABEL[it.severity] || it.severity}</Badge>
                  </div>
                  <div className="text-[11px] text-ink-400 mt-0.5">{it.detail}</div>
                  <div className="font-mono text-[10px] text-ink-500 mt-1">Evidência: {it.evidence}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={`Sugestões (${rep.suggestions.length})`} action={<Badge color="#d4ff3f">SUGESTÃO</Badge>}>
          <div className="p-3 space-y-2">
            {rep.suggestions.length === 0 && <div className="text-[11px] text-ink-500 p-2">Sem sugestões automáticas. Avalie o projeto manualmente.</div>}
            {rep.suggestions.map((s, i) => (
              <div key={i} className="p-2.5 bg-ink-850 border border-ink-700">
                <div className="text-xs text-ink-100 font-medium">{s.title}</div>
                <div className="text-[11px] text-ink-400 mt-0.5">{s.detail}</div>
                {s.basis && <div className="font-mono text-[10px] text-ink-500 mt-1">Base: {s.basis}</div>}
              </div>
            ))}
            <div className="text-[10px] text-ink-500 pt-1 flex items-start gap-1.5"><Info size={11} className="mt-0.5 shrink-0" /> Sugestões são recomendações determinísticas; não foram aplicadas ao projeto.</div>
          </div>
        </Panel>
      </div>

      <div className="text-[10.5px] text-ink-500 border border-ink-800 bg-ink-900/50 p-3 flex items-start gap-2">
        <ShieldCheck size={13} className="text-acid shrink-0 mt-0.5" />
        <span>Limites da análise: profundidade 6, até {String(rep.limits.max_files ?? 12000)} ficheiros, snapshot de até {String(rep.limits.max_hash_files ?? 3000)} ficheiros (hash até 2 MB). Excluídos: node_modules, vendor, dist, build e caches. Ficheiros .env, chaves, tokens e credenciais nunca são lidos ou indexados. Nenhum comando foi executado.</span>
      </div>
    </div>
  )
}

function StructureView({ detail, rep }: { detail: LocalDetail; rep: LocalReport }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { l: 'Ficheiros analisados', v: rep.structure.file_count },
          { l: 'Pastas', v: rep.structure.dir_count },
          { l: 'Tamanho total', v: fmtBytes(rep.structure.total_size) },
          { l: 'Snapshot de alterações', v: `${rep.structure.snapshot_files} ficheiro(s)` },
        ].map((c) => (
          <div key={c.l} className="brutal bg-ink-900 p-3">
            <div className="mono-label">{c.l}</div>
            <div className="text-lg font-semibold text-ink-100 mt-1">{c.v}</div>
          </div>
        ))}
      </div>
      {(rep.structure.truncated || rep.structure.snapshot_truncated) && (
        <div className="text-[11px] text-amber border border-amber/40 bg-[#221a0a] p-2">Projeto grande: a análise foi limitada por profundidade/número de ficheiros. Os resultados cobrem a parte percorrida.</div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <Panel title="Árvore de diretórios (2 níveis)" action={<Badge color="#4cc9f0">FACTO</Badge>}>
          <pre className="p-4 text-[11px] leading-relaxed font-mono text-ink-300 overflow-x-auto max-h-[460px] overflow-y-auto">{rep.structure.tree_lines.join('\n') || '(sem ficheiros)'}</pre>
        </Panel>
        <div className="space-y-3">
          <Panel title="Pastas / grupos principais">
            <div className="p-3">
              {rep.structure.top_level.length === 0 ? <div className="text-[11px] text-ink-500">Sem dados.</div> : (
                <table className="w-full text-[11px]">
                  <thead><tr className="text-ink-500 font-mono text-[10px] uppercase border-b border-ink-800"><th className="text-left py-1.5 font-normal">Nome</th><th className="text-right py-1.5 font-normal">Ficheiros</th><th className="text-right py-1.5 font-normal">Tamanho</th></tr></thead>
                  <tbody className="divide-y divide-ink-800">
                    {rep.structure.top_level.map((g) => (
                      <tr key={g.name}><td className="py-1.5 font-mono text-ink-200">{g.name}</td><td className="py-1.5 text-right font-mono text-ink-400">{g.files}</td><td className="py-1.5 text-right font-mono text-ink-400">{fmtBytes(g.size)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Panel>
          <Panel title="Linguagens por ficheiro">
            <div className="p-3 space-y-2">
              {Object.entries(rep.structure.language_counts).length === 0 && <div className="text-[11px] text-ink-500">Sem ficheiros de código reconhecidos.</div>}
              {Object.entries(rep.structure.language_counts).slice(0, 12).map(([name, n]) => (
                <div key={name}>
                  <div className="flex justify-between text-[11px] mb-0.5"><span className="text-ink-300">{name}</span><span className="font-mono text-ink-500">{n}</span></div>
                  <Progress value={(n / Math.max(1, rep.structure.language_counts[Object.keys(rep.structure.language_counts)[0]])) * 100} color="#4cc9f0" height={3} />
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Configurações detetadas">
            <div className="p-3 flex flex-wrap gap-1.5">
              {detail.configs.length === 0 ? <span className="text-[11px] text-ink-500">Sem ficheiros de configuração na raiz.</span> : detail.configs.map((c) => <Badge key={c} color="#a8b2c4">{c}</Badge>)}
              {detail.markers.length > 0 && <div className="w-full text-[10px] text-ink-500 mt-1">Marcadores: {detail.markers.join(', ')}</div>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function ChangesView({ detail, changes, onSync, onClear, busy }: {
  detail: LocalDetail; changes: LocalChange[]; onSync: () => void; onClear: () => void; busy: boolean
}) {
  return (
    <div className="space-y-3">
      <div className="brutal bg-ink-900 p-3.5 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-ink-100 font-medium">Monitorização de alterações {detail.analysis_status === 'done' ? 'ativa' : ''}</div>
          <p className="text-[11px] text-ink-500 mt-0.5 leading-snug">Eventos do sistema de ficheiros (watchdog) e sincronização manual por hash SHA-256. São guardados metadados e hashes, nunca o conteúdo dos ficheiros. Pastas excluídas e ficheiros sensíveis são ignorados.</p>
        </div>
        <Btn onClick={onSync} disabled={busy} className="text-[11px]">{busy ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Sincronizar agora</Btn>
        <Btn variant="ghost" onClick={onClear} disabled={changes.length === 0} className="text-[11px] text-ink-400"><Trash2 size={12} /> Limpar histórico</Btn>
      </div>
      {changes.length === 0 ? (
        <Panel><Empty title="Sem alterações registadas" hint="As alterações aparecem quando um ficheiro é adicionado, modificado ou removido, ou quando sincroniza manualmente." icon={<Clock size={26} />} /></Panel>
      ) : (
        <Panel title={`Histórico de alterações (${changes.length})`}>
          <div className="divide-y divide-ink-800">
            {changes.map((c) => (
              <div key={c.id} className="px-4 py-2.5 flex items-start gap-3">
                <span className="w-1 self-stretch shrink-0" style={{ background: CHANGE_COLOR[c.change_type] || '#7b869a' }} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge color={CHANGE_COLOR[c.change_type] || '#7b869a'}>{CHANGE_LABEL[c.change_type] || c.change_type}</Badge>
                    <span className="font-mono text-[11px] text-ink-100 break-all">{c.path}</span>
                    {c.is_config && <Badge color="#fbbf24">configuração</Badge>}
                    {c.kind === 'directory' && <Badge color="#a78bfa">estrutura</Badge>}
                    <Badge color={c.source === 'watch' ? '#4cc9f0' : '#a8b2c4'}>{c.source === 'watch' ? 'evento do sistema' : 'sincronização manual'}</Badge>
                  </div>
                  <div className="text-[10px] text-ink-500 mt-1">{c.summary}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-[10px] text-ink-500">{fmtDateTime(c.detected_at)}</div>
                  {c.size > 0 && <div className="font-mono text-[9.5px] text-ink-600 mt-0.5">{fmtBytes(c.size)}</div>}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
