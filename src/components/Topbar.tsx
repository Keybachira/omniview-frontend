import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Search, Plus, PanelRight, Sparkles, FolderKanban, ListChecks, BookOpen, Sun, Moon, Menu } from 'lucide-react'
import { api } from '../lib/api'
import { useUI } from '../lib/store'
import type { AppNotification, InsightResult } from '../lib/types'

interface Results {
  projects: { id: number; name: string; status: string }[]
  tasks: { id: number; title: string; status: string; project_id: number }[]
  notes: { id: number; title: string; kind: string }[]
}

export default function Topbar() {
  const nav = useNavigate()
  const ai = useUI((s) => s.aiStatus)
  const refreshAi = useUI((s) => s.refreshAiStatus)
  const rightOpen = useUI((s) => s.rightOpen)
  const setRightOpen = useUI((s) => s.setRightOpen)
  const setSidebarOpen = useUI((s) => s.setSidebarOpen)
  const dataRev = useUI((s) => s.dataRev)
  const theme = useUI((s) => s.theme)
  const setTheme = useUI((s) => s.setTheme)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Results | null>(null)
  const [open, setOpen] = useState(false)
  const [ins, setIns] = useState<InsightResult | null>(null)
  const [notifs, setNotifs] = useState<AppNotification[]>([])
  const [showNotif, setShowNotif] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const bellRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    refreshAi()
    const t = setInterval(refreshAi, 15000)
    return () => clearInterval(t)
  }, [refreshAi])

  useEffect(() => {
    api.insights().then(setIns).catch(() => {})
  }, [dataRev])

  const loadNotifs = () => { api.notifications().then(setNotifs).catch(() => {}) }
  useEffect(() => {
    loadNotifs()
    const t = setInterval(loadNotifs, 30000)
    return () => clearInterval(t)
  }, [dataRev])

  useEffect(() => {
    if (!q.trim()) { setRes(null); return }
    const t = setTimeout(() => {
      api.insights // keep type import used
      fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setRes).catch(() => {})
      setOpen(true)
    }, 220)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (boxRef.current && !boxRef.current.contains(target)) setOpen(false)
      if (bellRef.current && !bellRef.current.contains(target)) setShowNotif(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const critical = ins?.findings.filter((f) => f.severity === 'critical').length ?? 0
  const total = ins?.findings.length ?? 0
  const unread = notifs.filter((n) => !n.read).length
  const badge = unread + critical

  const readOne = async (n: AppNotification) => {
    if (n.read) return
    setNotifs((list) => list.map((x) => (x.id === n.id ? { ...x, read: 1 } : x)))
    try { await api.readNotification(n.id) } catch { /* ignore */ }
  }
  const readAll = async () => {
    setNotifs((list) => list.map((x) => ({ ...x, read: 1 })))
    try { await api.readAllNotifications() } catch { /* ignore */ }
  }

  return (
    <header className="h-12 shrink-0 border-b border-ink-700 bg-ink-900 flex items-center gap-3 px-3">
      <button onClick={() => setSidebarOpen(true)} className="lg:hidden flex items-center border border-ink-700 bg-ink-850 px-2 py-1.5 cursor-pointer hover:border-ink-500 shrink-0" title="Menu">
        <Menu size={14} className="text-ink-300" />
      </button>
      {/* Global search */}
      <div ref={boxRef} className="relative flex-1 max-w-[520px]">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => res && setOpen(true)}
          placeholder="Pesquisar projetos, tarefas, notas…"
          className="w-full bg-ink-950 border border-ink-700 pl-8 pr-12 py-1.5 text-xs outline-none focus:border-acid transition-colors placeholder:text-ink-500"
        />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[9px] text-ink-500 border border-ink-700 px-1 py-0.5">⌘K</span>
        {open && res && (
          <div className="absolute left-0 right-0 top-9 z-40 brutal bg-ink-900 max-h-[60vh] overflow-y-auto anim-in">
            {res.projects.length + res.tasks.length + res.notes.length === 0 && (
              <div className="px-3 py-3 text-xs text-ink-400">Sem resultados para “{q}”.</div>
            )}
            {res.projects.length > 0 && <Group label="Projetos" />}
            {res.projects.map((p) => (
              <button key={`p${p.id}`} onClick={() => { nav(`/projects/${p.id}`); setOpen(false) }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-ink-800 text-left cursor-pointer">
                <FolderKanban size={13} className="text-acid" /> {p.name}
              </button>
            ))}
            {res.tasks.length > 0 && <Group label="Tarefas" />}
            {res.tasks.map((t) => (
              <button key={`t${t.id}`} onClick={() => { nav(`/projects/${t.project_id}`); setOpen(false) }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-ink-800 text-left cursor-pointer">
                <ListChecks size={13} className="text-cyan" /> {t.title}
              </button>
            ))}
            {res.notes.length > 0 && <Group label="Notas" />}
            {res.notes.map((n) => (
              <button key={`n${n.id}`} onClick={() => { nav('/knowledge'); setOpen(false) }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-ink-800 text-left cursor-pointer">
                <BookOpen size={13} className="text-amber" /> {n.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Workspace selector (single local workspace) */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] text-ink-300 border border-ink-700 bg-ink-850 px-2 py-1.5">
          <span className="w-1.5 h-1.5 bg-acid" />
          My Workspace
        </div>

        {/* AI status */}
        <button onClick={() => nav('/settings')} title={ai?.connected ? `${ai.url} · ${ai.configured_model}` : ai?.error || 'Sem ligação ao Ollama'}
          className="flex items-center gap-1.5 text-[11px] border border-ink-700 bg-ink-850 px-2 py-1.5 cursor-pointer hover:border-ink-500">
          <span className={`w-1.5 h-1.5 rounded-full ${ai?.connected ? 'bg-acid pulse-dot' : 'bg-rose'}`} />
          <span className="hidden sm:inline">{ai?.connected ? 'IA online' : 'IA offline'}</span>
        </button>

        {/* Notifications */}
        <div className="relative" ref={bellRef}>
          <button onClick={() => setShowNotif((v) => !v)} title="Notificações e alertas de IA"
            className="relative flex items-center border border-ink-700 bg-ink-850 px-2 py-1.5 cursor-pointer hover:border-ink-500">
            <Bell size={14} className="text-ink-300" />
            {badge > 0 && (
              <span className={`absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-0.5 flex items-center justify-center font-mono text-[9px] ${critical || unread > 0 ? 'bg-rose text-ink-950' : 'bg-amber text-ink-950'}`}>
                {badge}
              </span>
            )}
          </button>
          {showNotif && (
            <div className="absolute right-0 top-10 w-[360px] z-40 brutal bg-ink-900 anim-in">
              <div className="px-3 py-2 border-b border-ink-700 flex items-center justify-between gap-2">
                <span className="mono-label">Notificações {unread > 0 && <span className="text-acid">({unread} novas)</span>}</span>
                <div className="flex items-center gap-2">
                  {unread > 0 && <button onClick={readAll} className="text-[11px] text-ink-300 hover:text-acid cursor-pointer">Marcar lidas</button>}
                  <button onClick={() => { setShowNotif(false); nav('/automations') }} className="text-[11px] text-acid hover:underline cursor-pointer">Automações</button>
                </div>
              </div>
              <div className="max-h-[260px] overflow-y-auto">
                {notifs.length === 0 ? (
                  <div className="px-3 py-4 text-xs text-ink-400">Sem notificações de automações.</div>
                ) : notifs.slice(0, 15).map((n) => (
                  <button key={n.id} onClick={() => readOne(n)} title={n.read ? '' : 'Marcar como lida'}
                    className={`w-full text-left px-3 py-2 border-b border-ink-800 text-xs cursor-pointer hover:bg-ink-850 ${n.read ? 'opacity-55' : ''}`}>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 shrink-0 ${n.severity === 'critical' ? 'bg-rose' : n.severity === 'warning' ? 'bg-amber' : n.severity === 'opportunity' ? 'bg-cyan' : 'bg-acid'}`} />
                      <span className="truncate text-ink-200 font-medium">{n.title}</span>
                      {!n.read && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-acid shrink-0" />}
                    </div>
                    <div className="pl-3 text-[11px] text-ink-400 mt-0.5 leading-snug">{n.message}</div>
                    <div className="pl-3 font-mono text-[9px] text-ink-600 mt-0.5">{new Date(n.created_at).toLocaleString('pt-PT')}</div>
                  </button>
                ))}
              </div>
              <div className="px-3 py-2 border-b border-t border-ink-700 flex items-center justify-between">
                <span className="mono-label">Alertas de IA ({total})</span>
                <button onClick={() => { setShowNotif(false); nav('/insights') }} className="text-[11px] text-acid hover:underline cursor-pointer">Ver todos</button>
              </div>
              <div className="max-h-[200px] overflow-y-auto">
                {!ins || ins.findings.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-ink-400">Sem alertas. Os projetos estão em ordem.</div>
                ) : ins.findings.slice(0, 8).map((f) => (
                  <div key={f.id} className="px-3 py-2 border-b border-ink-800 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 shrink-0 ${f.severity === 'critical' ? 'bg-rose' : f.severity === 'warning' ? 'bg-amber' : 'bg-cyan'}`} />
                      <span className="truncate text-ink-200">{f.title}</span>
                    </div>
                    <div className="pl-3 text-[11px] text-ink-500 mt-0.5">{f.kind === 'fact' ? 'Facto' : f.kind === 'estimate' ? 'Estimativa' : 'Previsão'}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Alternar tema"
          className="flex items-center border border-ink-700 bg-ink-850 px-2 py-1.5 cursor-pointer hover:border-ink-500">
          {theme === 'dark' ? <Sun size={14} className="text-acid" /> : <Moon size={14} className="text-acid" />}
        </button>
        <button onClick={() => nav('/projects?new=1')} title="Novo projeto"
          className="flex items-center gap-1 bg-acid text-ink-950 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-90 transition-colors">
          <Plus size={13} /> Novo
        </button>
        <button onClick={() => setRightOpen(!rightOpen)} title="Painel lateral"
          className="flex items-center border border-ink-700 bg-ink-850 px-2 py-1.5 cursor-pointer hover:border-ink-500">
          <PanelRight size={14} className={rightOpen ? 'text-acid' : 'text-ink-400'} />
        </button>
        <div title="Perfil local"
          className="w-7 h-7 bg-ink-800 border border-ink-600 flex items-center justify-center font-mono text-[10px] text-ink-300 select-none">
          OM
        </div>
      </div>
    </header>
  )
}

function Group({ label }: { label: string }) {
  return (
    <div className="px-3 pt-2.5 pb-1 mono-label flex items-center gap-1">
      <Sparkles size={9} /> {label}
    </div>
  )
}
