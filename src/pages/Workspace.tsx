import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowUpRight, CheckCircle2, Clock, Code, FolderKanban, FolderOpen, GitBranch, Layers,
  RefreshCw, ScanSearch, Search, Compass, Cpu, FileCode2, TestTube2, Wrench,
} from 'lucide-react'
import { api, fmtDate } from '../lib/api'
import type { LocalDashboardData, DashboardLocal } from '../lib/types'
import { useUI } from '../lib/store'
import { ANALYSIS_COLOR, ANALYSIS_LABEL, fmtAgo, fmtDateTime, shortPath } from '../lib/local'
import { Badge, Btn, Empty, Panel } from '../components/ui'

function cleanName(name: string | undefined): string {
  return (name || '').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim() || name || ''
}

export default function Workspace() {
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const dataRev = useUI((s) => s.dataRev)
  const [data, setData] = useState<LocalDashboardData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [attrsOpen, setAttrsOpen] = useState(true)

  const load = useCallback(() => {
    api.localDashboard(30).then(setData).catch((e) => setErr(e.message))
  }, [])
  useEffect(() => { load() }, [load, dataRev])
  useEffect(() => {
    if (!data) return
    if (!selectedId && data.local_projects.length) setSelectedId(data.local_projects[0].id)
    if (selectedId && !data.local_projects.some((p) => p.id === selectedId)) setSelectedId(data.local_projects[0]?.id ?? null)
  }, [data, selectedId])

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

  const filteredProjects = data.local_projects.filter((p) =>
    [p.name, p.path, ...p.languages, ...p.frameworks, p.app_type].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  )
  const selected = data.local_projects.find((p) => p.id === selectedId) || null

  const openProject = () => {
    if (!selected) return
    if (selected.imported_project_id) nav(`/projects/${selected.imported_project_id}`)
    else nav(`/explorer?id=${selected.id}`)
  }

  const k = data.kpi

  return (
    <div className="h-full flex flex-col overflow-hidden bg-ink-950">
      {/* compact sub-header context */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 border-b border-ink-700 bg-ink-900">
        <div className="flex items-center gap-3 min-w-0">
          <span className="mono-label hidden sm:inline">Workspace ativo</span>
          <span className="w-1.5 h-1.5 bg-acid shrink-0" />
          <span className="text-[12px] text-ink-200 truncate">My Workspace</span>
          <span className="font-mono text-[10px] text-ink-500 hidden md:inline">· {data.local_projects.length} projeto(s) descoberto(s)</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Btn onClick={rescan} disabled={busy} className="text-[11px]">
            {busy ? <RefreshCw size={12} className="animate-spin" /> : <ScanSearch size={12} />} {busy ? 'A analisar…' : 'Reanalisar'}
          </Btn>
          <Btn onClick={() => nav('/local')} className="text-[11px] hidden sm:inline-flex"><FolderOpen size={12} /> Local</Btn>
          <Btn onClick={() => nav('/explorer')} className="text-[11px] hidden sm:inline-flex"><Compass size={12} /> Explorer</Btn>
        </div>
      </div>

      {/* 3-column cinematic body */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-0">
        {/* LEFT — project selection */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-ink-700 bg-ink-900 flex flex-col min-h-0">
          <div className="px-3 pt-3 pb-2 border-b border-ink-700">
            <div className="mono-label mb-2">Project selection</div>
            <div className="flex items-center gap-2 bg-ink-950 border border-ink-700 px-2 py-1.5">
              <Search size={13} className="text-ink-500 shrink-0" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pesquisar projeto…"
                className="flex-1 bg-transparent text-[12px] outline-none placeholder:text-ink-500" />
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1">
            {filteredProjects.length === 0 && (
              <div className="text-[11px] text-ink-500 p-3">Sem projetos descobertos. Ligue uma pasta em Local Projects.</div>
            )}
            {filteredProjects.map((p) => {
              const active = p.id === selectedId
              return (
                <button key={p.id} onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left px-2.5 py-2.5 border transition-all ${active ? 'border-acid bg-ink-800' : 'border-ink-700 bg-ink-850 hover:border-ink-500'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-ink-100 truncate font-medium">{cleanName(p.name)}</span>
                    <span className={`w-1.5 h-1.5 shrink-0 ${p.analysis_status === 'done' ? 'bg-acid' : p.analysis_status === 'error' ? 'bg-rose' : 'bg-amber'}`} />
                  </div>
                  <div className="font-mono text-[9.5px] text-ink-500 truncate mt-0.5">{p.app_type || 'projeto'} · {p.languages.slice(0, 2).join(', ') || '—'}</div>
                  {active && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {p.frameworks.slice(0, 3).map((f) => <Badge key={f} color="#4cc9f0">{f}</Badge>)}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
          <div className="px-3 py-2 border-t border-ink-700 flex items-center justify-between text-[10px] text-ink-500">
            <span>{k.discovered_projects} descobertos</span>
            <Link to="/local" className="text-acid hover:underline">Gerir</Link>
          </div>
        </aside>

        {/* CENTER — protagonist */}
        <section className="lg:col-span-6 relative flex items-center justify-center min-h-0 overflow-hidden bg-ink-950">
          {/* subtle grid */}
          <div className="absolute inset-0 opacity-[0.06] pointer-events-none" style={{
            backgroundImage: 'linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }} />
          {/* radial glow */}
          <div className="absolute inset-0 pointer-events-none" style={{
            background: 'radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--accent) 14%, transparent) 0%, transparent 55%)',
          }} />

          {!selected && (
            <div className="relative z-10 text-center text-ink-400">
              <FolderOpen size={40} className="mx-auto mb-3 text-ink-600" />
              <div className="text-sm">Selecione um projeto à esquerda</div>
            </div>
          )}

          {selected && <Protagonist project={selected} />}

          {/* floating meta bottom-left */}
          {selected && (
            <div className="absolute bottom-4 left-4 z-20 max-w-[60%]">
              <div className="mono-label mb-1">{selected.app_type || 'projeto'}</div>
              <div className="text-[11px] text-ink-400 truncate">{shortPath(selected.path, 52)}</div>
            </div>
          )}
        </section>

        {/* RIGHT — attributes */}
        <aside className={`lg:col-span-3 border-t lg:border-t-0 lg:border-l border-ink-700 bg-ink-900 flex flex-col min-h-0 ${attrsOpen ? '' : 'hidden lg:flex'}`}>
          <div className="px-3 pt-3 pb-2 border-b border-ink-700 flex items-center justify-between">
            <div className="mono-label">Project attributes</div>
            <button onClick={() => setAttrsOpen((v) => !v)} className="lg:hidden text-[10px] text-ink-400 hover:text-acid cursor-pointer">
              {attrsOpen ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
            {!selected && <Empty title="Sem projeto selecionado" hint="Escolha um projeto na lista à esquerda." icon={<FolderOpen size={24} />} />}

            {selected && (
              <>
                <div>
                  <div className="mono-label mb-1" style={{ color: 'var(--accent)' }}>{selected.app_type || 'projeto'}</div>
                  <h2 className="text-2xl display font-semibold tracking-tight leading-tight">{cleanName(selected.name)}</h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge color={ANALYSIS_COLOR[selected.analysis_status] || '#7b869a'}>{ANALYSIS_LABEL[selected.analysis_status] || selected.analysis_status}</Badge>
                    {selected.is_monorepo && <Badge color="#a78bfa"><Layers size={9} /> monorepo</Badge>}
                    {selected.git_present && <Badge color="#a8b2c4"><GitBranch size={9} /> {selected.git_branch || 'git'}</Badge>}
                    {!selected.git_present && <Badge color="#7b869a">sem git</Badge>}
                  </div>
                </div>

                {/* big numeric attributes */}
                <div className="grid grid-cols-2 gap-2">
                  <Attr label="Ficheiros" value={selected.file_count} icon={<FileCode2 size={12} />} />
                  <Attr label="Módulos" value={selected.modules_count} icon={<Layers size={12} />} />
                  <Attr label="Problemas" value={selected.issues_count} icon={<AlertTriangle size={12} />}
                    tone={selected.issues_count ? 'warn' : 'ok'} />
                  <Attr label="Alterações" value={selected.changes_count} icon={<Wrench size={12} />} />
                </div>

                {/* health bar */}
                <div className="bg-ink-850 border border-ink-700 p-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="mono-label">Saúde técnica</span>
                    <span className="font-mono text-[11px] text-ink-200">{healthScore(selected)}%</span>
                  </div>
                  <div className="w-full bg-ink-700 overflow-hidden" style={{ height: 6 }}>
                    <div style={{ height: 6, width: `${healthScore(selected)}%`, background: healthScore(selected) > 70 ? 'var(--ok)' : healthScore(selected) > 40 ? 'var(--warn)' : 'var(--danger)' }} />
                  </div>
                  <div className="text-[10px] text-ink-500 mt-1.5 leading-snug">
                    {selected.issues_count ? `${selected.issues_count} problema(s) detetado(s)` : 'Sem problemas estruturais detetados'}
                    {selected.has_tests ? ' · testes identificados' : ' · sem testes identificados'}
                  </div>
                </div>

                {/* languages */}
                <AttrList label="Linguagens" items={selected.languages} color="var(--accent)" />
                <AttrList label="Frameworks" items={selected.frameworks} color="var(--text-muted)" />
                <AttrList label="Tecnologias" items={selected.technologies} color="var(--text-dim)" />

                {/* tests */}
                <div className="bg-ink-850 border border-ink-700 p-2.5">
                  <div className="mono-label mb-1.5 flex items-center gap-1.5"><TestTube2 size={11} /> Testes</div>
                  <div className="text-[12px] text-ink-200">{selected.has_tests ? 'Identificados' : 'Não identificados'}</div>
                  {selected.has_tests && (
                    <div className="mt-1.5 text-[10.5px] text-ink-400">Testes detetados na análise do projeto.</div>
                  )}
                </div>

                {/* architecture */}
                <div className="bg-ink-850 border border-ink-700 p-2.5">
                  <div className="mono-label mb-1.5">Arquitetura</div>
                  <div className="text-[12px] text-ink-200 leading-snug">{selected.architecture || 'Ainda não analisada'}</div>
                </div>

                {/* git */}
                <div className="bg-ink-850 border border-ink-700 p-2.5 space-y-1">
                  <div className="mono-label mb-1.5 flex items-center gap-1.5"><GitBranch size={11} /> Git</div>
                  <Row k="Branch" v={selected.git_present ? (selected.git_branch || '—') : 'sem git'} />
                  <Row k="Último commit" v={fmtDateTime(selected.git_last_commit_at)} />
                  <Row k="Última modificação" v={fmtDateTime(selected.last_modified_at)} />
                  <Row k="Última alteração" v={selected.last_change_summary || '—'} />
                </div>

                {/* activity */}
                <div className="bg-ink-850 border border-ink-700 p-2.5 space-y-1">
                  <div className="mono-label mb-1.5 flex items-center gap-1.5"><Activity size={11} /> Atividade</div>
                  <Row k="Alterações registadas" v={String(selected.changes_count)} />
                  <Row k="Inativo há" v={fmtAgo(selected.inactive_days)} />
                  <Row k="Última atividade" v={fmtDateTime(selected.last_activity_at)} />
                  <Row k="Origem da atividade" v={selected.last_activity_source || '—'} />
                </div>

                {/* workspace kpis compact */}
                <div className="bg-ink-850 border border-ink-700 p-2.5">
                  <div className="mono-label mb-1.5">Workspace</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <MiniStat label="Descobertos" value={k.discovered_projects} />
                    <MiniStat label="Importados" value={k.imported_projects} />
                    <MiniStat label="Ativos" value={k.active_projects} />
                    <MiniStat label="Problemas" value={k.projects_with_problems} />
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* bottom action bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-t border-ink-700 bg-ink-900">
        <div className="text-[11px] text-ink-500 truncate">
          {selected ? `Selecionado: ${cleanName(selected.name)}` : 'Nenhum projeto selecionado'}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {selected && !attrsOpen && (
            <Btn onClick={() => setAttrsOpen(true)} className="lg:hidden text-[11px]">Atributos</Btn>
          )}
          <button
            onClick={openProject}
            disabled={!selected}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[12px] font-semibold uppercase tracking-wider bg-acid text-ink-950 border border-acid hover:opacity-90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowUpRight size={14} /> Open Project
          </button>
        </div>
      </div>
    </div>
  )
}

function Protagonist({ project }: { project: DashboardLocal }) {
  const cleaned = (project.name || '').replace(/&[a-z]+;/gi, '').trim()
  const m = cleaned.match(/[A-Za-zÀ-ÿ]/)
  const letter = (m ? m[0] : '?').toUpperCase()
  const techs = [...project.frameworks, ...project.languages, ...project.technologies].slice(0, 8)
  return (
    <div className="relative z-10 flex flex-col items-center justify-center w-full h-full px-6">
      {/* orbit rings */}
      <div className="relative w-[min(46vh,420px)] h-[min(46vh,420px)] flex items-center justify-center">
        <svg viewBox="0 0 420 420" className="absolute inset-0 w-full h-full" aria-hidden>
          <defs>
            <radialGradient id="glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
              <stop offset="60%" stopColor="var(--accent)" stopOpacity="0.05" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="210" cy="210" r="200" fill="url(#glow)" />
          {[60, 110, 160, 205].map((r, i) => (
            <circle key={r} cx="210" cy="210" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray={i % 2 === 0 ? '4 6' : '2 8'} opacity="0.7" />
          ))}
          {/* crosshair */}
          <line x1="210" y1="5" x2="210" y2="415" stroke="var(--border)" strokeWidth="1" />
          <line x1="5" y1="210" x2="415" y2="210" stroke="var(--border)" strokeWidth="1" />
          {/* orbiting dots */}
          {techs.map((_, i) => {
            const angle = (i / Math.max(1, techs.length)) * Math.PI * 2 - Math.PI / 2
            const r = 160
            const x = 210 + Math.cos(angle) * r
            const y = 210 + Math.sin(angle) * r
            return <circle key={i} cx={x} cy={y} r="3" fill="var(--accent)" />
          })}
        </svg>

        {/* monogram */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="display text-[150px] leading-none font-bold select-none" style={{
            color: 'var(--text)',
            textShadow: '0 0 40px color-mix(in srgb, var(--accent) 35%, transparent)',
          }}>
            {letter}
          </div>
          <div className="mt-2 mono-label text-center" style={{ color: 'var(--accent)' }}>
            {cleanName(project.name)}
          </div>
        </div>
      </div>

      {/* tech orbit labels */}
      {techs.length > 0 && (
        <div className="mt-4 flex flex-wrap justify-center gap-1.5 max-w-[90%]">
          {techs.map((t) => (
            <span key={t} className="font-mono text-[10px] px-2 py-0.5 border border-ink-700 bg-ink-900/60 text-ink-300 backdrop-blur-sm">
              {t}
            </span>
          ))}
        </div>
      )}

      {/* status line */}
      <div className="mt-3 flex items-center gap-2 text-[10.5px] text-ink-500 font-mono">
        <span className={`w-1.5 h-1.5 ${project.analysis_status === 'done' ? 'bg-acid' : project.analysis_status === 'error' ? 'bg-rose' : 'bg-amber'}`} />
        {ANALYSIS_LABEL[project.analysis_status] || project.analysis_status}
        <span>·</span>
        <span>{project.file_count} ficheiros</span>
        <span>·</span>
        <span>{project.git_present ? (project.git_branch || 'git') : 'sem git'}</span>
      </div>
    </div>
  )
}

function healthScore(p: DashboardLocal): number {
  let s = 60
  if (p.analysis_status === 'done') s += 20
  if (p.has_tests) s += 10
  const issues = p.issues_count ?? 0
  s -= Math.min(40, issues * 8)
  if (p.git_present) s += 5
  if (p.file_count > 0) s += 5
  return Math.max(0, Math.min(100, s))
}

function Attr({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone?: 'ok' | 'warn' }) {
  const color = tone === 'warn' ? 'var(--warn)' : tone === 'ok' ? 'var(--ok)' : 'var(--text)'
  return (
    <div className="bg-ink-850 border border-ink-700 p-2.5">
      <div className="mono-label mb-1 flex items-center gap-1.5">{icon} {label}</div>
      <div className="text-xl display font-semibold" style={{ color }}>{value}</div>
    </div>
  )
}

function AttrList({ label, items, color }: { label: string; items: string[]; color: string }) {
  if (!items || items.length === 0) return null
  return (
    <div className="bg-ink-850 border border-ink-700 p-2.5">
      <div className="mono-label mb-1.5">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.map((t) => (
          <span key={t} className="font-mono text-[10px] px-1.5 py-0.5 border" style={{ color, borderColor: 'var(--border)', background: 'var(--panel)' }}>
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-start justify-between gap-2 text-[11px]">
      <span className="text-ink-500 shrink-0">{k}</span>
      <span className="text-ink-200 text-right truncate" title={v}>{v}</span>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-ink-900 border border-ink-700 px-2 py-1.5">
      <div className="mono-label leading-tight">{label}</div>
      <div className="text-sm display font-semibold mt-0.5">{value}</div>
    </div>
  )
}