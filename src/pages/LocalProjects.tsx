import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, Check, Eye, EyeOff, ExternalLink, FolderOpen, FolderPlus, History, Loader2, RefreshCw, ScanSearch,
  Search, ShieldCheck, Trash2, Unplug,
} from 'lucide-react'
import { api } from '../lib/api'
import type { LocalProject, WorkspaceDirectory, WorkspaceLog } from '../lib/types'
import { useUI } from '../lib/store'
import {
  ANALYSIS_COLOR, ANALYSIS_LABEL, STAGE_LABEL, fmtAgo, fmtDateTime, progressOf, shortPath,
} from '../lib/local'
import { Badge, Btn, Empty, Input, Modal, PageHeader, Panel, Progress, Select } from '../components/ui'

type Filter = 'all' | 'available' | 'imported' | 'ignored' | 'pending'

export default function LocalProjects() {
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const [dirs, setDirs] = useState<WorkspaceDirectory[]>([])
  const [projects, setProjects] = useState<LocalProject[]>([])
  const [logs, setLogs] = useState<WorkspaceLog[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const [showManual, setShowManual] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [delDir, setDelDir] = useState<WorkspaceDirectory | null>(null)
  const [unlinkTarget, setUnlinkTarget] = useState<LocalProject | null>(null)
  const [showLogs, setShowLogs] = useState(false)

  const loadProjects = useCallback(async () => {
    try { setProjects(await api.localProjects({ include_ignored: true })) } catch { /* keep last */ }
  }, [])
  const load = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([api.directories(), api.localProjects({ include_ignored: true })])
      setDirs(d); setProjects(p)
    } catch (e) { notify('Erro ao carregar projetos locais', (e as Error).message, 'error') } finally { setLoading(false) }
  }, [notify])
  useEffect(() => { load() }, [load])

  const anyRunning = projects.some((p) => p.analysis_status === 'running')
  useEffect(() => {
    if (!anyRunning) return
    const t = setInterval(async () => {
      await loadProjects()
      try { setDirs(await api.directories()) } catch { /* ignore */ }
    }, 1500)
    return () => clearInterval(t)
  }, [anyRunning, loadProjects])

  const loadLogs = async () => {
    try { setLogs(await api.workspaceLogs(80)) } catch (e) { notify('Erro ao carregar registo', (e as Error).message, 'error') }
  }
  useEffect(() => { if (showLogs) loadLogs() }, [showLogs])

  const pickFolder = async () => {
    if (busy) return
    setBusy('pick')
    try {
      const res = await api.pickDirectory()
      if (res.path) {
        const d = await api.addDirectory(res.path)
        notify('Pasta conectada', d.path, 'success')
        await load()
      }
    } catch (e) { notify('Não foi possível abrir o seletor de pastas', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const addManual = async () => {
    if (!manual.trim() || busy) return
    setBusy('add')
    try {
      const d = await api.addDirectory(manual.trim())
      setManual(''); setShowManual(false)
      notify('Pasta conectada', d.path, 'success')
      await load()
    } catch (e) { notify('Caminho inválido', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const confirmRemoveDir = async () => {
    if (!delDir) return
    const d = delDir; setDelDir(null); setBusy('remove')
    try {
      await api.deleteDirectory(d.id)
      notify('Pasta desconectada', 'Os ficheiros originais não foram alterados.', 'info')
      await load(); bumpData()
    } catch (e) { notify('Erro', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const toggleWatch = async (d: WorkspaceDirectory) => {
    try {
      const r = await api.updateDirectory(d.id, { enabled: !d.enabled })
      notify(r.enabled ? 'Monitorização ligada' : 'Monitorização desligada', shortPath(d.path, 50), 'info')
      await load()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const scanOne = async (d: WorkspaceDirectory) => {
    if (busy) return
    setBusy(`scan-${d.id}`)
    try {
      const r = await api.scanDirectory(d.id)
      notify('Análise de pasta concluída', `${r.scan.found} projeto(s): ${r.scan.new} novo(s), ${r.scan.updated} atualizado(s), ${r.scan.removed} removido(s).`, 'success')
      await load()
    } catch (e) { notify('Erro ao analisar pasta', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const scanAll = async () => {
    if (busy) return
    setBusy('scan-all')
    try {
      const r = await api.scanAll()
      const newCount = r.results.reduce((s, x) => s + x.new, 0)
      notify('Pastas analisadas', `${r.projects.length} projeto(s) descoberto(s); ${newCount} novo(s).`, r.errors.length ? 'warning' : 'success')
      if (r.errors.length) notify('Algumas pastas não puderam ser lidas', r.errors.map((e) => `${shortPath(e.path, 35)}: ${e.error}`).join(' · '), 'warning')
      await load()
    } catch (e) { notify('Erro ao analisar pastas', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const importSelected = async () => {
    const ids = projects.filter((p) => selected.has(p.id) && !p.imported_project_id && !p.ignored && p.exists).map((p) => p.id)
    if (!ids.length) { notify('Nada para importar', 'Selecione projetos disponíveis.', 'info'); return }
    if (busy) return
    setBusy('import')
    try {
      const r = await api.importLocal(ids, true)
      const ok = r.results.filter((x) => x.project_id).length
      const errs = r.results.filter((x) => x.error)
      notify('Projetos importados', `${ok} referência(s) criada(s). Análise inicial em curso.`, errs.length ? 'warning' : 'success')
      if (errs.length) notify('Alguns projetos falharam', errs.map((x) => x.error).join(' · '), 'warning')
      setSelected(new Set())
      await load(); bumpData()
    } catch (e) { notify('Erro ao importar', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const runAnalysis = async (p: LocalProject) => {
    setBusy(`an-${p.id}`)
    try {
      if (p.imported_project_id) await api.refreshLocal(p.id)
      else await api.analyzeLocal(p.id)
      notify('Análise iniciada', `${p.name} — as etapas aparecem no cartão.`, 'info')
      await load()
    } catch (e) { notify('Não foi possível analisar', (e as Error).message, 'error') } finally { setBusy(null) }
  }

  const toggleIgnore = async (p: LocalProject) => {
    try {
      await api.ignoreLocal(p.id, !p.ignored)
      notify(p.ignored ? 'Projeto reativado' : 'Projeto ignorado', p.name, 'info')
      await load()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const confirmUnlink = async () => {
    if (!unlinkTarget) return
    const p = unlinkTarget; setUnlinkTarget(null)
    try {
      await api.unlinkLocal(p.id)
      notify('Associação removida', 'O projeto saiu do OMNIVIEW. Os ficheiros originais não foram alterados.', 'info')
      await load(); bumpData()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return projects.filter((p) => {
      if (filter === 'available' && (p.imported_project_id || p.ignored)) return false
      if (filter === 'imported' && !p.imported_project_id) return false
      if (filter === 'ignored' && !p.ignored) return false
      if (filter === 'pending' && p.ignored) return false
      if (needle && ![p.name, p.path, p.app_type, ...p.languages, ...p.frameworks].join(' ').toLowerCase().includes(needle)) return false
      return true
    })
  }, [projects, filter, q])

  const selectableIds = filtered.filter((p) => !p.imported_project_id && !p.ignored && p.exists).map((p) => p.id)
  const toggleSel = (id: number) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelected(next)
  }
  const counts = {
    all: projects.length,
    available: projects.filter((p) => !p.imported_project_id && !p.ignored).length,
    imported: projects.filter((p) => p.imported_project_id && !p.ignored).length,
    pending: projects.filter((p) => !p.ignored).length,
    ignored: projects.filter((p) => p.ignored).length,
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Local Projects" subtitle="Conecte pastas do computador, descubra projetos reais, importe referências e acompanhe alterações.">
        <Btn variant="primary" onClick={pickFolder} disabled={!!busy}>{busy === 'pick' ? <Loader2 size={13} className="animate-spin" /> : <FolderOpen size={13} />} Escolher pasta</Btn>
        <Btn onClick={() => setShowManual((v) => !v)}><FolderPlus size={13} /> Adicionar caminho</Btn>
        <Btn onClick={scanAll} disabled={!!busy || dirs.length === 0}>{busy === 'scan-all' ? <Loader2 size={13} className="animate-spin" /> : <ScanSearch size={13} />} {busy === 'scan-all' ? 'A analisar…' : 'Analisar tudo'}</Btn>
      </PageHeader>

      {showManual && (
        <div className="brutal bg-ink-900 p-3 mb-4 flex flex-wrap gap-2 items-center anim-in">
          <span className="mono-label">Caminho absoluto</span>
          <Input autoFocus value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addManual()}
            placeholder="Ex.: D:\Projects" className="font-mono text-xs flex-1 min-w-[260px]" />
          <Btn variant="primary" onClick={addManual} disabled={!!busy || !manual.trim()}>{busy === 'add' ? 'A validar…' : 'Conectar pasta'}</Btn>
          <Btn variant="ghost" onClick={() => { setShowManual(false); setManual('') }}>Cancelar</Btn>
          <div className="w-full text-[10.5px] text-ink-500">O caminho é validado no disco. Use o botão <b>Escolher pasta</b> para abrir o seletor nativo do Windows.</div>
        </div>
      )}

      <div className="brutal bg-ink-900 p-3 mb-4 flex items-start gap-2 text-[11px] text-ink-400">
        <ShieldCheck size={14} className="text-acid shrink-0 mt-0.5" />
        <div>
          Leitura apenas: o OMNIVIEW não modifica ficheiros dos projetos, não executa scripts/builds/instalações e ignora <span className="font-mono">node_modules, vendor, dist, build</span>, caches e ficheiros sensíveis (<span className="font-mono">.env</span>, chaves, tokens, credenciais). Pode desligar a monitorização de cada pasta.
        </div>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">Pastas conectadas <span className="font-mono text-[10px] text-ink-500 ml-1">{dirs.length}</span></h2>
        <span className="font-mono text-[10px] text-ink-500">{dirs.filter((d) => d.watching).length} monitorizada(s)</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-5">
        {!loading && dirs.length === 0 && (
          <Panel className="lg:col-span-2"><Empty title="Nenhuma pasta conectada" hint="Use 'Escolher pasta' para abrir o seletor nativo do Windows e selecionar, por exemplo, D:\Projects." icon={<FolderOpen size={26} />} /></Panel>
        )}
        {dirs.map((d) => (
          <div key={d.id} className="brutal bg-ink-900 p-3.5 anim-in">
            <div className="flex items-start gap-2.5">
              <FolderOpen size={16} className={d.exists ? 'text-acid mt-0.5 shrink-0' : 'text-rose mt-0.5 shrink-0'} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-ink-100">{d.label || 'Pasta de trabalho'}</span>
                  {!d.exists && <Badge color="#fb7185">pasta ausente</Badge>}
                  {d.watching ? <Badge color="#d4ff3f">● a monitorizar</Badge> : <Badge color="#7b869a">monitorização desligada</Badge>}
                </div>
                <div className="font-mono text-[11px] text-ink-300 mt-1 break-all" title={d.path}>{d.path}</div>
                <div className="text-[10.5px] text-ink-500 mt-1.5">
                  {d.project_count} projeto(s) descoberto(s) · {d.imported_count} importado(s) · última análise {fmtDateTime(d.last_scan_at)}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              <Btn onClick={() => scanOne(d)} disabled={!!busy || !d.exists} className="text-[11px]">
                {busy === `scan-${d.id}` ? <Loader2 size={12} className="animate-spin" /> : <ScanSearch size={12} />} Analisar pasta
              </Btn>
              <Btn onClick={() => toggleWatch(d)} disabled={!!busy} className="text-[11px]">
                {d.enabled ? <EyeOff size={12} /> : <Eye size={12} />} {d.enabled ? 'Desligar monitorização' : 'Ligar monitorização'}
              </Btn>
              <Btn variant="ghost" onClick={() => setDelDir(d)} disabled={!!busy} className="text-[11px] ml-auto text-ink-400 hover:text-rose"><Trash2 size={12} /> Remover pasta</Btn>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold tracking-wide mr-2">Projetos descobertos</h2>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por nome, stack, caminho…" className="pl-8 w-[240px] text-xs" />
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="w-[190px] text-xs">
          <option value="all">Todos ({counts.all})</option>
          <option value="available">Por importar ({counts.available})</option>
          <option value="imported">Importados ({counts.imported})</option>
          <option value="pending">Ativos, por analisar ({counts.pending})</option>
          <option value="ignored">Ignorados ({counts.ignored})</option>
        </Select>
        <Btn variant="ghost" onClick={() => { load(); loadLogs() }} className="text-[11px]"><RefreshCw size={12} /> Atualizar</Btn>
        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-[10px] text-ink-500">{selected.size} selecionado(s)</span>
          <Btn onClick={() => setSelected(new Set(selectableIds))} disabled={selectableIds.length === 0} className="text-[11px]">Selecionar todos</Btn>
          <Btn variant="primary" onClick={importSelected} disabled={selected.size === 0 || !!busy} className="text-[11px]">
            {busy === 'import' ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Importar selecionados ({selected.size})
          </Btn>
        </div>
      </div>

      {anyRunning && <div className="mb-3 text-[11px] text-cyan flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Análise em curso — a interface atualiza automaticamente.</div>}
      {!loading && filtered.length === 0 && (
        <Panel><Empty title="Sem projetos nesta vista" hint={projects.length === 0 ? 'Analise as pastas conectadas para descobrir projetos.' : 'Ajuste o filtro ou a pesquisa.'} icon={<ScanSearch size={26} />} /></Panel>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {filtered.map((p, i) => {
          const selectable = !p.imported_project_id && !p.ignored && p.exists
          const isSel = selected.has(p.id)
          const an = p.analysis
          return (
            <div key={p.id} className={`brutal bg-ink-900 p-3.5 anim-in flex flex-col ${p.ignored ? 'opacity-60' : ''} ${isSel ? 'border-acid/60' : ''}`} style={{ animationDelay: `${i * 25}ms` }}>
              <div className="flex items-start gap-2.5">
                <input type="checkbox" checked={isSel} disabled={!selectable} onChange={() => toggleSel(p.id)} title={selectable ? 'Selecionar para importar' : 'Já importado, ignorado ou pasta ausente'} className="mt-1 accent-[#d4ff3f]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button onClick={() => nav(`/explorer?id=${p.id}`)} className="text-sm font-semibold text-ink-100 hover:text-acid cursor-pointer text-left">{p.name}</button>
                    {p.app_type && <Badge color="#4cc9f0">{p.app_type}</Badge>}
                    {p.is_monorepo && <Badge color="#a78bfa">monorepo · {p.modules.length} módulo(s)</Badge>}
                    {p.imported_project_id && <Badge color="#d4ff3f">importado #{p.imported_project_id}</Badge>}
                    {p.ignored && <Badge color="#7b869a">ignorado</Badge>}
                    {!p.exists && <Badge color="#fb7185">pasta ausente</Badge>}
                  </div>
                  <div className="font-mono text-[10px] text-ink-500 mt-1 break-all" title={p.path}>{p.path}</div>
                </div>
                <Badge color={ANALYSIS_COLOR[p.analysis_status] || '#7b869a'}>{ANALYSIS_LABEL[p.analysis_status] || p.analysis_status}</Badge>
              </div>

              {p.description && <p className="text-[11px] text-ink-400 mt-2 line-clamp-2 pl-6">{p.description}</p>}

              <div className="flex flex-wrap gap-1 mt-2.5 pl-6">
                {p.languages.slice(0, 4).map((l) => <Badge key={`l-${l}`} color="#a8b2c4">{l}</Badge>)}
                {p.frameworks.slice(0, 6).map((f) => <Badge key={`f-${f}`} color="#d4ff3f">{f}</Badge>)}
                {p.git_present && <Badge color="#a8b2c4">git: {p.git_branch || 'sim'}</Badge>}
                <span className="font-mono text-[10px] text-ink-600 ml-1">{p.file_count} ficheiro(s) · {p.dir_count} pasta(s) · {fmtAgo(p.changes_count ? 0 : null).replace('hoje', `${p.changes_count} alteração(ões)`)}</span>
              </div>

              {an && (
                <div className="mt-2.5 pl-6">
                  {p.analysis_status === 'running' && (
                    <>
                      <div className="flex justify-between text-[10px] text-ink-400 mb-1">
                        <span>{STAGE_LABEL[an.stage] || an.stage}</span><span className="font-mono">{progressOf(an)}%</span>
                      </div>
                      <Progress value={progressOf(an)} color="#4cc9f0" height={4} />
                    </>
                  )}
                  {p.analysis_status === 'done' && (
                    <div className="text-[10.5px] text-ink-400 flex flex-wrap gap-x-3 gap-y-1">
                      <span>{an.architecture || 'Arquitetura analisada'}</span>
                      <span className={an.has_tests ? 'text-acid' : 'text-amber'}>Testes: {an.has_tests ? 'sim' : 'não'}</span>
                      <span className={an.issue_count ? 'text-amber' : 'text-ink-500'}>{an.issue_count || 0} problema(s)</span>
                      <span className="text-ink-600">atualizada {fmtDateTime(an.updated_at)}</span>
                    </div>
                  )}
                  {p.analysis_status === 'error' && <div className="text-[10.5px] text-rose">Erro na análise: {an.error || 'ver detalhes no Explorer'}</div>}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 mt-3 pl-6">
                {!p.imported_project_id && (
                  <Btn variant="primary" className="text-[11px]" disabled={!!busy || p.ignored || !p.exists}
                    onClick={async () => {
                      if (busy) return
                      setBusy('import')
                      try {
                        await api.importLocal([p.id], true)
                        notify('Projeto importado', `${p.name} — análise inicial em curso.`, 'success')
                        await load(); bumpData()
                      } catch (e) { notify('Erro ao importar', (e as Error).message, 'error') } finally { setBusy(null) }
                    }}><Check size={12} /> Importar</Btn>
                )}
                {p.imported_project_id && (
                  <>
                    <Btn className="text-[11px]" onClick={() => nav(`/projects/${p.imported_project_id}`)}><ExternalLink size={12} /> Abrir projeto</Btn>
                    <Btn className="text-[11px]" onClick={() => nav(`/explorer?id=${p.id}`)}><Search size={12} /> Explorer</Btn>
                  </>
                )}
                {!p.imported_project_id && p.analysis_status === 'done' && (
                  <Btn className="text-[11px]" onClick={() => nav(`/explorer?id=${p.id}`)}><Search size={12} /> Ver análise</Btn>
                )}
                <Btn className="text-[11px]" onClick={() => runAnalysis(p)} disabled={!!busy || p.ignored || !p.exists}>
                  {busy === `an-${p.id}` || p.analysis_status === 'running' ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} {p.imported_project_id ? 'Atualizar análise' : 'Analisar'}
                </Btn>
                <Btn variant="ghost" className="text-[11px]" onClick={() => toggleIgnore(p)} title={p.ignored ? 'Reativar projeto' : 'Ignorar projeto'}>
                  {p.ignored ? <Eye size={12} /> : <EyeOff size={12} />} {p.ignored ? 'Reativar' : 'Ignorar'}
                </Btn>
                {p.imported_project_id && (
                  <Btn variant="ghost" className="text-[11px] ml-auto text-ink-400 hover:text-rose" onClick={() => setUnlinkTarget(p)}><Unplug size={12} /> Desassociar</Btn>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-5 brutal bg-ink-900">
        <button onClick={() => setShowLogs((v) => !v)} className="w-full flex items-center gap-2 px-4 py-2.5 text-left cursor-pointer">
          <History size={13} className="text-ink-400" />
          <span className="mono-label">Registo de operações</span>
          <span className="ml-auto text-[10px] text-ink-500">{showLogs ? 'Ocultar' : 'Mostrar'}</span>
        </button>
        {showLogs && (
          <div className="border-t border-ink-700 max-h-[280px] overflow-y-auto divide-y divide-ink-800">
            {!logs && <div className="p-3 text-[11px] text-ink-500">A carregar…</div>}
            {logs && logs.length === 0 && <div className="p-3 text-[11px] text-ink-500">Sem operações registadas.</div>}
            {logs?.map((l) => (
              <div key={l.id} className="px-4 py-2 flex items-start gap-3">
                <span className="font-mono text-[9.5px] text-ink-500 shrink-0 w-[105px]">{fmtDateTime(l.created_at)}</span>
                <span className="font-mono text-[10px] text-acid shrink-0 w-[150px] truncate">{l.action}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-ink-300 break-words">{l.detail}</div>
                  {l.target && <div className="font-mono text-[9.5px] text-ink-500 break-all">{l.target}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!delDir} onClose={() => setDelDir(null)} title="Remover pasta conectada" width={460}>
        <p className="text-sm text-ink-300">Desconectar <b className="font-mono text-xs">{delDir?.path}</b> remove a pasta e os projetos descobertos desta lista. Os projetos já importados continuam em Gestão e <b>os ficheiros originais não são apagados</b>.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setDelDir(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={confirmRemoveDir}><Trash2 size={13} /> Remover pasta</Btn>
        </div>
      </Modal>

      <Modal open={!!unlinkTarget} onClose={() => setUnlinkTarget(null)} title="Remover associação" width={480}>
        <div className="text-sm text-ink-300 space-y-2">
          <p>Remover <b>{unlinkTarget?.name}</b> do OMNIVIEW apaga o projeto de gestão (tarefas, milestones, riscos e canvas associados) e a ligação à pasta local.</p>
          <p className="text-amber flex items-start gap-1.5 text-xs"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> Os ficheiros originais em <span className="font-mono break-all">{unlinkTarget?.path}</span> <b>não são alterados nem apagados</b>. O projeto continua descoberto e pode ser importado novamente.</p>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setUnlinkTarget(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={confirmUnlink}><Unplug size={13} /> Remover associação</Btn>
        </div>
      </Modal>
    </div>
  )
}
