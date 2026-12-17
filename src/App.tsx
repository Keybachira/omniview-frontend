import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import RightPanel from './components/RightPanel'
import OnboardingWizard from './components/OnboardingWizard'
import { api } from './lib/api'
import { useUI } from './lib/store'
import Workspace from './pages/Workspace'
import LocalProjects from './pages/LocalProjects'
import Explorer from './pages/Explorer'
import Brain from './pages/Brain'
import Overview from './pages/Overview'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Tasks from './pages/Tasks'
import Knowledge from './pages/Knowledge'
import Analytics from './pages/Analytics'
import Insights from './pages/Insights'
import Automations from './pages/Automations'
import SettingsPage from './pages/Settings'
import AiProvidersPage from './pages/AiProviders'

const CanvasPage = lazy(() => import('./pages/CanvasPage'))

function Toasts() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismissToast)
  const tones: Record<string, string> = {
    info: 'border-ink-600', success: 'border-acid', error: 'border-rose', warning: 'border-amber',
  }
  return (
    <div className="fixed bottom-4 right-4 z-[60] space-y-2 w-[300px]">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }}
            onClick={() => dismiss(t.id)}
            className={`brutal bg-ink-900 px-3 py-2 cursor-pointer border-l-4 ${tones[t.tone]}`}>
            <div className="text-xs font-medium">{t.title}</div>
            {t.message && <div className="text-[11px] text-ink-400 mt-0.5">{t.message}</div>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function Shell() {
  const refreshAi = useUI((s) => s.refreshAiStatus)
  const sidebarOpen = useUI((s) => s.sidebarOpen)
  const setSidebarOpen = useUI((s) => s.setSidebarOpen)
  const rightOpen = useUI((s) => s.rightOpen)
  const [showOnboarding, setShowOnboarding] = useState(false)
  useEffect(() => { refreshAi() }, [refreshAi])
  useEffect(() => {
    api.workspaceStatus().then((st) => { if (st.needs_onboarding) setShowOnboarding(true) }).catch(() => { })
  }, [])
  return (
    <div className="h-screen w-screen flex overflow-hidden relative">
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <div className={`fixed lg:static inset-y-0 left-0 z-50 lg:z-auto h-full transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <Sidebar />
      </div>
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <div className="flex-1 flex min-h-0">
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <Routes>
              <Route path="/" element={<Workspace />} />
              <Route path="/local" element={<LocalProjects />} />
              <Route path="/explorer" element={<Explorer />} />
              <Route path="/brain" element={<Brain />} />
              <Route path="/overview" element={<Overview />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/canvas" element={<Suspense fallback={<div className="p-6 text-xs text-ink-400">A carregar canvas…</div>}><CanvasPage /></Suspense>} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/knowledge" element={<Knowledge />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/automations" element={<Automations />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/ai-providers" element={<AiProvidersPage />} />
              <Route path="*" element={<div className="p-6 text-sm text-ink-400">Página não encontrada.</div>} />
            </Routes>
          </main>
          {rightOpen && (
            <div className={`fixed lg:static inset-y-0 right-0 z-50 lg:z-auto h-full transition-transform duration-200 ${rightOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}>
              <RightPanel />
            </div>
          )}
        </div>
      </div>
      <Toasts />
      <OnboardingWizard open={showOnboarding} onClose={() => setShowOnboarding(false)} />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}
