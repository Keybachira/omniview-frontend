import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowUpRight, CheckCircle2, Clock, Code, FolderKanban, FolderOpen, GitBranch, Layers,
  RefreshCw, ScanSearch, Wrench, Search, Compass,
} from 'lucide-react'
import { api, fmtDate } from '../lib/api'
import type { LocalDashboardData } from '../lib/types'
import { useUI } from '../lib/store'
import { ANALYSIS_COLOR, ANALYSIS_LABEL, CHANGE_COLOR, CHANGE_LABEL, fmtAgo, fmtDateTime, progressOf, shortPath } from '../lib/local'
import { Badge, Btn, Empty, PageHeader, Panel, PriorityBadge, Progress, STATUS_COLOR, STATUS_LABEL, StatusBadge } from '../components/ui'

const card = 'brutal hud bg-ink-850 p-4 anim-in'

export default function Workspace() {
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const dataRev = useUI((s) => s.dataRev)
  const [data, setData] = useState<LocalDashboardData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(() => {
    api.localDashboard(30).then(setData).catch((e) => setErr(e.message))
  }, [])
  useEffect(() => { load() }, [load, dataRev])

  const rescan = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await api.scanAll()
      const n = res.projects.length
      notify('Pastas reanalisadas', `${n} projeto(s) descoberto(s) em ${res.results.length} pasta(s).`, 'success')
      if (res.errors.length) notify('Algumas pastas falharam', res.errors.map((e) => `${shortPath(e.path, 30)}: ${e.error}`).join(' · '), 'warning')
      load()
      useUI.getState().bumpData()
    } catch (e) { notify('Erro ao analisar pastas', (e as Error).message, 'error') } finally { setBusy(false) }
  }

  if (err) return <div className="p-6 text-sm text-rose">Erro ao carregar: {err}</div>
  if (!data) return <div className="p-6 text-xs text-ink-400">A carregar workspace…</div>

  const k = data.kpi
  const kpis = [
    { label: 'Projetos descobertos', value: k.discovered_projects, sub: `${k.directories} pasta(s) conectada(s)`, icon: FolderOpen, color: '#4cc9f0' },
    { label: 'Importados para gestão', value: k.imported_projects, sub: `${k.management_projects} projeto(s) no total`, icon: FolderKanban, color: '#d4ff3f' },
    { label: 'Ativos (gestão)', value: k.active_projects, sub: `${k.recent_active_projects} com atividade recente`, icon: Activity, color: '#4cc9f0' },
    { label: 'Sem atividade recente', value: k.stalled_projects, sub: `mais de ${data.stalled_days} dias sem atividade`, icon: Clock, color: k.stalled_projects ? '#fbbf24' : '#7b869a' },
    { label: 'Com problemas', value: k.projects_with_problems, sub: 'código e/ou tarefas atrasadas', icon: AlertTriangle, color: k.projects_with_problems ? '#fb7185' : '#7b869a' },
    { label: 'Alterações (7 dias)', value: k.changes_last_7d, sub: `${k.analyses_done} análise(s) concluída(s)`, icon: Wrench, color: '#a78bfa' },
  ]
  const maxTech = Math.max(1, ...data.tech_counts.map((t) => t.count))
  const unimported = data.local_projects.filter((p) => !p.imported_project_id)
  const filteredProjects = data.local_projects.filter((p) => [p.name, p.path, ...p.languages, ...p.frameworks, p.app_type].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const selected = data.local_projects.find((p) => p.id === selectedId) || null

  useEffect(() => {
    if (!data) return
    if (!selectedId && data.local_projects.length) setSelectedId(data.local_projects[0].id)
    if (selectedId && !data.local_projects.some((p) => p.id === selectedId)) setSelectedId(data.local_projects[0]?.id ?? null)
  }, [data, selectedId])

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="My Workspace" subtitle="Centro de comando dos projetos que existem no computador: gestão e código no mesmo lugar.">
        <Btn onClick={rescan} disabled={busy}>{busy ? <RefreshCw size={13} className="animate-spin" /> : <ScanSearch size={13} />} {busy ? 'A analisar…' : 'Reanalisar pastas'}</Btn>
        <Btn onClick={() => nav('/local')}><FolderOpen size={13} /> Local Projects</Btn>
        <Btn variant="primary" onClick={() => nav('/explorer')}><ArrowUpRight size={13} /> Project Explorer</Btn>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mb-4">
        <Panel title="Projetos locais" className="lg:col-span-4">
          <div className="p-3">
            <div className="flex items-center gap-2 mb-2">
              <Search size={13} className="text-ink-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pesquisar projeto…"
                className="flex-1 bg-ink-950 border border-ink-700 px-2 py-1 text-[11px] outline-none focus:border-acid" />
            </div>
            <div className="space-y-1 max-h-[260px] overflow-y-auto pr-1">
              {filteredProjects.length === 0 && <div className="text-[11px] text-ink-500 p-2">Sem projetos descobertos.</div>}
              {filteredProjects.map((p) => (
                <button key={p.id} onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left px-2 py-2 border transition-colors ${selectedId === p.id ? 'border-acid bg-ink-800' : 'border-ink-700 bg-ink-850 hover:border-ink-500'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-ink-100 truncate">{p.name}</span>
                    <span className={`w-1.5 h-1.5 shrink-0 ${p.analysis_status === 'done' ? 'bg-acid' : p.analysis_status === 'error' ? 'bg-rose' : 'bg-amber'}`} />
                  </div>
                  <div className="font-mono text-[9px] text-ink-500 truncate mt-0.5">{p.app_type} · {p.languages.slice(0, 2).join(', ') || '—'}</div>
                </button>
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Projeto selecionado" className="lg:col-span-5">
          <div className="p-4">
            {!selected && <Empty title="Selecione um projeto" hint="Escolha um projeto na lista à esquerda." icon={<FolderOpen size={24} />} />}
            {selected && (
              <div className="space-y-3">
                <div>
                  <div className="text-[10px] mono-label mb-1">{selected.app_type || 'projeto'}</div>
                  <h2 className="text-xl display font-semibold tracking-tight">{selected.name}</h2>
                  <div className="font-mono text-[10px] text-ink-500 mt-1 truncate" title={selected.path}>{selected.path}</div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-ink-850 border border-ink-700 p-2"><span className="mono-label block mb-1">Linguagens</span><span className="text-ink-200">{selected.languages.join(', ') || '—'}</span></div>
                  <div className="bg-ink-850 border border-ink-700 p-2"><span className="mono-label block mb-1">Frameworks</span><span className="text-ink-200">{selected.frameworks.join(', ') || '—'}</span></div>
                  <div className="bg-ink-850 border border-ink-700 p-2"><span className="mono-label block mb-1">Análise</span><span className="text-ink-200">{selected.analysis_status}</span></div>
                  <div className="bg-ink-850 border border-ink-700 p-2"><span className="mono-label block mb-1">Git</span><span className="text-ink-200">{selected.git_present ? selected.git_branch || 'branch' : 'sem git'}</span></div>
                </div>
                <div className="text-[11px] text-ink-300 leading-snug">{selected.description || selected.analysis_summary || 'Sem descrição disponível.'}</div>
                <div className="flex gap-2">
                  {selected.imported_project_id && <Btn variant="primary" onClick={() => nav(`/projects/${selected.imported_project_id}`)}><ArrowUpRight size={12} /> Abrir projeto</Btn>}
                  {!selected.imported_project_id && <Btn variant="primary" onClick={() => nav('/explorer')}><ArrowUpRight size={12} /> Importar / analisar</Btn>}
                  <Btn onClick={() => nav('/explorer')}><Compass size={12} /> Explorer</Btn>
                </div>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Estado do workspace" className="lg:col-span-3">
          <div className="p-3 space-y-2">
            {kpis.map((c, i) => (
              <div key={c.label} className="flex items-center justify-between gap-2 bg-ink-850 border border-ink-700 px-2 py-1.5">
                <div className="min-w-0">
                  <div className="mono-label leading-tight truncate">{c.label}</div>
                  <div className="text-[9px] text-ink-500 truncate">{c.sub}</div>
                </div>
                <div className="text-lg display font-semibold shrink-0" style={{ color: c.color }}>{c.value}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>


      {data.local_projects.length === 0 && data.projects.length === 0 && (
        <Panel className="mb-4"><Empty title="Ainda não há projetos" hint="Ligue uma pasta do computador para descobrir projetos reais, ou crie um projeto manual em Projects." icon={<FolderOpen size={26} />} /></Panel>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">
        <Panel title="Projetos por tecnologia" className="xl:col-span-1">
          <div className="p-4 space-y-2.5">
            {data.tech_counts.length === 0 && <div className="text-[11px] text-ink-500">Sem tecnologias detetadas. Conecte uma pasta e analise os projetos.</div>}
            {data.tech_counts.slice(0, 12).map((t) => (
              <div key={t.name}>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-ink-300 truncate">{t.name}</span>
                  <span className="font-mono text-[10px] text-ink-400">{t.count} projeto(s)</span>
                </div>
                <Progress value={(t.count / maxTech) * 100} color="#4cc9f0" height={4} />
              </div>
            ))}
            {data.language_counts.length > 0 && (
              <div className="pt-2 border-t border-ink-800 flex flex-wrap gap-1.5">
                {data.language_counts.slice(0, 10).map((l) => <Badge key={l.name} color="#a8b2c4">{l.name} · {l.count}</Badge>)}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Distribuição por diretório" className="xl:col-span-1">
          <div className="p-4 space-y-3">
            {data.directory_distribution.length === 0 && <div className="text-[11px] text-ink-500">Nenhuma pasta conectada.</div>}
            {data.directory_distribution.map((d) => (
              <div key={d.id} className="border border-ink-700 bg-ink-850 p-2.5">
                <div className="font-mono text-[11px] text-ink-100 truncate" title={d.path}>{shortPath(d.path, 42)}</div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <Badge color="#4cc9f0">{d.projects} descoberto(s)</Badge>
                  <Badge color="#d4ff3f">{d.imported} importado(s)</Badge>
                  {d.watching ? <Badge color="#d4ff3f">● monitorizada</Badge> : <Badge color="#7b869a">monitorização desligada</Badge>}
                  {!d.exists && <Badge color="#fb7185">pasta ausente</Badge>}
                </div>
                <div className="text-[10px] text-ink-500 mt-1.5">Análises: {d.analysis_status.done || 0} concluída(s), {d.analysis_status.running || 0} em curso, {d.analysis_status.pending || 0} por analisar{d.analysis_status.error ? `, ${d.analysis_status.error} com erro` : ''}</div>
              </div>
            ))}
            <Link to="/local" className="inline-flex items-center gap-1 text-[11px] text-acid hover:underline">Gerir pastas e projetos <ArrowUpRight size={11} /></Link>
          </div>
        </Panel>

        <Panel title="Estado da análise" className="xl:col-span-1">
          <div className="p-4 grid grid-cols-2 gap-2">
            {(['done', 'running', 'pending', 'error'] as const).map((s) => (
              <div key={s} className="border border-ink-700 bg-ink-850 p-3">
                <div className="mono-label" style={{ color: ANALYSIS_COLOR[s] }}>{ANALYSIS_LABEL[s]}</div>
                <div className="text-xl font-semibold mt-1" style={{ color: ANALYSIS_COLOR[s] }}>{data.analysis_status[s] || 0}</div>
              </div>
            ))}
            <div className="col-span-2 text-[10.5px] text-ink-500 leading-relaxed">
              A análise é apenas de metadados. Nunca executa scripts, builds ou instalações e ignora <span className="font-mono">node_modules, vendor, dist, build</span>, caches e ficheiros sensíveis.
            </div>
          </div>
        </Panel>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">Projetos · Gestão × Código</h2>
        <span className="font-mono text-[10px] text-ink-500">{data.projects.length} projeto(s) de gestão</span>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-5">
        {data.projects.length === 0 && <Panel className="xl:col-span-2"><Empty title="Sem projetos de gestão" hint="Importe um projeto local ou crie um projeto manual." /></Panel>}
        {data.projects.map((p, i) => (
          <div key={p.id} className="brutal bg-ink-900 anim-in" style={{ animationDelay: `${i * 30}ms` }}>
            <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-ink-700">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link to={`/projects/${p.id}`} className="text-sm font-semibold text-ink-100 hover:text-acid">{p.name}</Link>
                  <StatusBadge s={p.status} /><PriorityBadge p={p.priority} />
                  {p.source_type === 'local' && <Badge color="#4cc9f0">pasta local</Badge>}
                </div>
                {p.code && <div className="font-mono text-[10px] text-ink-500 mt-1 truncate" title={p.code.path}>{p.code.path}</div>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {p.code && <Btn onClick={() => nav(`/explorer?id=${p.code!.id}`)} className="text-[11px]">Explorer</Btn>}
                <Btn onClick={() => nav(`/projects/${p.id}`)} className="text-[11px]">Gestão</Btn>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-ink-800">
              <div className="p-4">
                <div className="mono-label mb-2 flex items-center gap-1.5"><FolderKanban size={11} /> A · Gestão</div>
                <div className="mb-2">
                  <div className="flex justify-between text-[10px] text-ink-500 mb-1">
                    <span>{p.management.task_done}/{p.management.task_total} tarefas concluídas</span>
                    <span className="font-mono">{p.management.progress}%</span>
                  </div>
                  <Progress value={p.management.progress} color={STATUS_COLOR[p.status] || '#d4ff3f'} />
                </div>
                <div className="text-[11px] text-ink-400 space-y-1">
                  <div className="flex justify-between"><span>Tarefas atrasadas</span><span className={p.management.task_overdue ? 'text-rose font-mono' : 'font-mono text-ink-500'}>{p.management.task_overdue}</span></div>
                  <div className="flex justify-between"><span>Próximo prazo de tarefa</span><span className="font-mono text-ink-500">{fmtDate(p.management.next_due)}</span></div>
                  <div className="flex justify-between"><span>Milestones abertos</span><span className="font-mono text-ink-500">{p.management.milestones_open}/{p.management.milestones_total}</span></div>
                  <div className="flex justify-between"><span>Prazo do projeto</span><span className="font-mono text-ink-500">{fmtDate(p.due_date)}</span></div>
                </div>
              </div>
              <div className="p-4">
                <div className="mono-label mb-2 flex items-center gap-1.5"><Code size={11} /> B · Código</div>
                {p.code ? (
                  <>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {p.code.app_type && <Badge color="#4cc9f0">{p.code.app_type}</Badge>}
                      <Badge color={ANALYSIS_COLOR[p.code.analysis_status] || '#7b869a'}>{ANALYSIS_LABEL[p.code.analysis_status] || p.code.analysis_status}</Badge>
                      <Badge color={p.code.has_tests ? '#d4ff3f' : '#fbbf24'}>Testes: {p.code.has_tests ? 'sim' : 'não'}</Badge>
                      <Badge color={p.code.git_present ? '#a8b2c4' : '#7b869a'}><GitBranch size={9} /> {p.code.git_present ? (p.code.git_branch || 'git') : 'sem git'}</Badge>
                      {p.code.is_monorepo && <Badge color="#a78bfa"><Layers size={9} /> monorepo</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {[...p.code.frameworks, ...p.code.languages].slice(0, 6).map((t) => <Badge key={t} color="#a8b2c4">{t}</Badge>)}
                    </div>
                    <div className="text-[11px] text-ink-400 space-y-1">
                      <div className="truncate" title={p.code.architecture}>{p.code.architecture || 'Arquitetura ainda não analisada'}</div>
                      <div className="flex justify-between"><span>Problemas no código</span><span className={p.code.issues_count ? 'text-amber font-mono' : 'font-mono text-ink-500'}>{p.code.issues_count}</span></div>
                      <div className="flex justify-between"><span>Última atividade do código</span><span className="font-mono text-ink-500">{fmtAgo(p.code.inactive_days)}</span></div>
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-ink-500 leading-relaxed">
                    Este projeto de gestão não tem uma pasta local analisada associada.
                    <Link to="/local" className="text-acid hover:underline ml-1">Importar projeto local</Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">
        <Panel title={`Projetos sem atividade recente (${data.stalled.length})`} className="xl:col-span-1">
          <div className="p-3 space-y-2 max-h-[260px] overflow-y-auto">
            {data.stalled.length === 0 && <div className="text-[11px] text-ink-500 p-1">Todos os projetos tiveram atividade nos últimos {data.stalled_days} dias.</div>}
            {data.stalled.map((s) => (
              <div key={`${s.kind}-${s.id}`} className="flex items-start gap-2 bg-ink-850 border border-ink-700 p-2">
                <Clock size={13} className="text-amber mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-ink-100 truncate">{s.name}</div>
                  <div className="text-[10px] text-ink-500 mt-0.5">{fmtAgo(s.inactive_days)} · última atividade {fmtDateTime(s.last_activity_at)}</div>
                </div>
                {s.imported_project_id && s.kind === 'project' && <Link to={`/projects/${s.id}`} className="text-[10px] text-acid hover:underline shrink-0">Abrir</Link>}
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={`Projetos com problemas (${data.problems.length})`} className="xl:col-span-1">
          <div className="p-3 space-y-2 max-h-[260px] overflow-y-auto">
            {data.problems.length === 0 && <div className="text-[11px] text-ink-500 p-1">Nenhum problema estrutural ou atraso detetado.</div>}
            {data.problems.map((p) => (
              <Link key={`${p.kind || 'local'}-${p.id}`} to={p.kind === 'project' ? `/projects/${p.id}` : `/explorer?id=${p.id}`}
                className="block bg-ink-850 border border-ink-700 p-2 hover:border-ink-500">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-ink-100 truncate">{p.name}</span>
                  <Badge color="#fb7185">{(p.issues_count ?? p.issue_count ?? p.issues?.length ?? 0)} ponto(s)</Badge>
                </div>
                {(p.issues || []).slice(0, 2).map((it, idx) => <div key={idx} className="text-[10.5px] text-ink-400 mt-1 truncate">• {it.title}</div>)}
              </Link>
            ))}
          </div>
        </Panel>

        <Panel title="Últimas alterações" className="xl:col-span-1">
          <div className="p-3 space-y-2 max-h-[260px] overflow-y-auto">
            {data.recent_changes.length === 0 && <div className="text-[11px] text-ink-500 p-1">Sem alterações registadas. A monitorização regista ficheiros adicionados, modificados e removidos.</div>}
            {data.recent_changes.map((c) => (
              <div key={c.id} className="flex items-start gap-2 bg-ink-850 border border-ink-700 p-2">
                <span className="w-1 self-stretch shrink-0" style={{ background: CHANGE_COLOR[c.change_type] || '#7b869a' }} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-ink-100 truncate" title={c.summary}>{c.summary || `${CHANGE_LABEL[c.change_type] || c.change_type}: ${c.path}`}</div>
                  <div className="text-[10px] text-ink-500 font-mono mt-0.5 truncate">{c.project_name} · {fmtDateTime(c.detected_at)}{c.is_config ? ' · configuração' : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title={`Projetos descobertos (${data.local_projects.length})`} className="mb-4"
        action={<Link to="/local" className="text-[10px] text-acid hover:underline">Gerir importação</Link>}>
        {data.local_projects.length === 0 ? <Empty title="Nenhum projeto descoberto" hint="Conecte uma pasta em Local Projects e execute a análise." icon={<FolderOpen size={24} />} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11.5px]">
              <thead>
                <tr className="border-b border-ink-700 text-ink-500 font-mono text-[10px] uppercase tracking-wider">
                  <th className="px-3 py-2 font-normal">Projeto</th>
                  <th className="px-3 py-2 font-normal">Tipo / Stack</th>
                  <th className="px-3 py-2 font-normal">Git / Atividade</th>
                  <th className="px-3 py-2 font-normal">Análise</th>
                  <th className="px-3 py-2 font-normal">Testes</th>
                  <th className="px-3 py-2 font-normal">Gestão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {data.local_projects.map((p) => (
                  <tr key={p.id} className="hover:bg-ink-850">
                    <td className="px-3 py-2 align-top">
                      <Link to={`/explorer?id=${p.id}`} className="text-ink-100 hover:text-acid font-medium">{p.name}</Link>
                      <div className="font-mono text-[9.5px] text-ink-500 truncate max-w-[260px]" title={p.path}>{shortPath(p.path, 44)}</div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <div className="flex flex-wrap gap-1">
                        {p.app_type && <Badge color="#4cc9f0">{p.app_type}</Badge>}
                        {p.is_monorepo && <Badge color="#a78bfa">monorepo</Badge>}
                        {[...p.frameworks, ...p.languages].slice(0, 4).map((t) => <Badge key={t} color="#a8b2c4">{t}</Badge>)}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top text-ink-400">
                      <div className="flex items-center gap-1"><GitBranch size={11} className={p.git_present ? 'text-ink-300' : 'text-ink-600'} /> {p.git_present ? (p.git_branch || 'git') : 'sem git'}</div>
                      <div className="text-[10px] text-ink-500 mt-0.5">{fmtAgo(p.inactive_days)}</div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <Badge color={ANALYSIS_COLOR[p.analysis_status] || '#7b869a'}>{ANALYSIS_LABEL[p.analysis_status] || p.analysis_status}</Badge>
                      {p.analysis && p.analysis_status === 'running' && <div className="mt-1 w-[90px]"><Progress value={progressOf(p.analysis)} color="#4cc9f0" height={3} /></div>}
                      {p.analysis_status === 'done' && <div className="text-[10px] text-ink-500 mt-0.5">{p.issues_count} problema(s)</div>}
                    </td>
                    <td className="px-3 py-2 align-top">
                      {p.preview ? <Badge color={p.has_tests ? '#d4ff3f' : '#fbbf24'}>{p.has_tests ? 'sim' : 'não'}</Badge> : <span className="text-ink-600">—</span>}
                    </td>
                    <td className="px-3 py-2 align-top">
                      {p.imported_project_id ? <Badge color="#d4ff3f"><CheckCircle2 size={9} /> importado</Badge> : <span className="text-[10px] text-ink-500">só descoberto</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {unimported.length > 0 && (
        <div className="text-[11px] text-ink-500 mb-6">
          {unimported.length} projeto(s) descoberto(s) ainda não importado(s). <Link to="/local" className="text-acid hover:underline">Importar em Local Projects</Link>.
        </div>
      )}
      <div className="pb-4 flex items-center gap-2 text-[10.5px] text-ink-500">
        <ScanSearch size={12} /> Dados de {new Date(data.generated_at).toLocaleString('pt-PT')} · projeto gerido e código local ligados pelo mesmo registo.
      </div>
    </div>
  )
}
