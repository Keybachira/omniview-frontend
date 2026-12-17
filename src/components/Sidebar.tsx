import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, FolderKanban, PenTool, ListChecks, BookOpen, BarChart3, Sparkles, Zap, Settings as SettingsIcon, Cpu,
  FolderOpen, Compass, Brain, Cpu as CpuIcon,
} from 'lucide-react'
import { useUI } from '../lib/store'

const closeSidebarOnMobile = () => { if (typeof window !== 'undefined' && window.innerWidth < 1024) useUI.getState().setSidebarOpen(false) }

const GROUPS = [
  { label: 'WORKSPACE', items: [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/local', label: 'My Workspace', icon: FolderOpen },
    { to: '/explorer', label: 'Local Projects', icon: Compass },
  ]},
  { label: 'MANAGEMENT', items: [
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/tasks', label: 'Tasks', icon: ListChecks },
    { to: '/overview', label: 'Roadmaps', icon: LayoutDashboard },
  ]},
  { label: 'VISUALIZATION', items: [
    { to: '/canvas', label: 'Infinite Canvas', icon: PenTool },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  ]},
  { label: 'INTELLIGENCE', items: [
    { to: '/brain', label: 'Project Brain', icon: Brain },
    { to: '/knowledge', label: 'Knowledge', icon: BookOpen },
    { to: '/insights', label: 'AI Insights', icon: Sparkles },
    { to: '/automations', label: 'Automations', icon: Zap },
  ]},
  { label: 'SYSTEM', items: [
    { to: '/ai-providers', label: 'AI Providers', icon: Cpu },
    { to: '/settings', label: 'Settings', icon: SettingsIcon },
  ]},
]

export default function Sidebar() {
  const ai = useUI((s) => s.aiStatus)
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-2.5 px-2.5 py-2 text-[13px] border-l-2 transition-all ${
      isActive
        ? 'border-acid bg-ink-800 text-ink-100'
        : 'border-transparent text-ink-400 hover:text-ink-100 hover:bg-ink-850 hover:border-ink-600'
    }`
  return (
    <aside className="w-[212px] shrink-0 h-full bg-ink-900 border-r border-ink-700 flex flex-col">
      <div className="px-4 pt-5 pb-4 flex items-center gap-2.5">
        <div className="w-7 h-7 bg-acid flex items-center justify-center text-ink-950 font-black text-sm select-none">O</div>
        <div>
          <div className="text-sm font-bold tracking-[0.18em] leading-none">OMNIVIEW</div>
          <div className="font-mono text-[9px] text-ink-500 tracking-wider mt-1">LOCAL-FIRST · v0.4</div>
        </div>
      </div>

      <div className="px-4 pb-2">
        <div className="h-px bg-ink-700" />
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="px-2.5 pt-3 pb-1.5 flex items-center gap-2">
              <span className="mono-label">{g.label}</span>
              <span className="flex-1 h-px bg-ink-800" />
            </div>
            {g.items.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end as boolean | undefined} className={linkCls} onClick={closeSidebarOnMobile}>
                {({ isActive }) => (
                  <>
                    <Icon size={15} className={isActive ? 'text-acid' : 'text-ink-500 group-hover:text-ink-300'} />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-ink-700">
        <NavLink to="/ai-providers" className="flex items-center gap-2 px-2 py-1.5 bg-ink-850 brutal-hover border border-ink-700" onClick={closeSidebarOnMobile}>
          <CpuIcon size={14} className={ai?.connected ? 'text-acid' : 'text-rose'} />
          <div className="min-w-0">
            <div className="text-[11px] leading-tight truncate">{ai?.connected ? 'IA ligada' : 'IA offline'}</div>
            <div className="font-mono text-[9px] text-ink-500 truncate">{ai?.connected ? ai.configured_model : 'Ollama indisponível'}</div>
          </div>
          <span className={`ml-auto w-1.5 h-1.5 rounded-full shrink-0 ${ai?.connected ? 'bg-acid' : 'bg-rose'}`} />
        </NavLink>
      </div>
    </aside>
  )
}