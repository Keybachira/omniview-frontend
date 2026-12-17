import { create } from 'zustand'
import { api } from './api'
import type { AiStatus, CanvasNode } from './types'

export interface Toast {
  id: number
  title: string
  message?: string
  tone: 'info' | 'success' | 'error' | 'warning'
}

interface UIState {
  theme: 'dark' | 'light'
  setTheme: (t: 'dark' | 'light') => void
  aiStatus: AiStatus | null
  refreshAiStatus: () => Promise<void>
  rightOpen: boolean
  setRightOpen: (v: boolean) => void
  sidebarOpen: boolean
  setSidebarOpen: (v: boolean) => void
  rightTab: 'ai' | 'props'
  setRightTab: (t: 'ai' | 'props') => void
  selectedNode: CanvasNode | null
  setSelectedNode: (n: CanvasNode | null) => void
  nodeUpdater: ((id: string, patch: Partial<CanvasNode>) => void) | null
  setNodeUpdater: (fn: ((id: string, patch: Partial<CanvasNode>) => void) | null) => void
  toasts: Toast[]
  notify: (title: string, message?: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  dataRev: number
  bumpData: () => void
  pendingPrompt: string | null
  setPendingPrompt: (p: string | null) => void
}

let toastId = 1

const initialTheme: 'dark' | 'light' =
  (typeof localStorage !== 'undefined' && (localStorage.getItem('omniview-theme') as 'dark' | 'light' | null)) ||
  'light'

if (typeof document !== 'undefined') document.documentElement.dataset.theme = initialTheme

export const useUI = create<UIState>((set, get) => ({
  theme: initialTheme,
  setTheme: (t) => {
    if (typeof document !== 'undefined') document.documentElement.dataset.theme = t
    if (typeof localStorage !== 'undefined') localStorage.setItem('omniview-theme', t)
    set({ theme: t })
  },
  aiStatus: null,
  refreshAiStatus: async () => {
    try {
      const st = await api.aiStatus()
      set({ aiStatus: st })
    } catch {
      set({ aiStatus: { connected: false, url: '', models: [], configured_model: '', error: 'API offline' } })
    }
  },
  rightOpen: (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  setRightOpen: (v) => set({ rightOpen: v }),
  sidebarOpen: (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  setSidebarOpen: (v) => set({ sidebarOpen: v }),
  rightTab: 'ai',
  setRightTab: (t) => set({ rightTab: t }),
  selectedNode: null,
  setSelectedNode: (n) => set({ selectedNode: n }),
  nodeUpdater: null,
  setNodeUpdater: (fn) => set({ nodeUpdater: fn }),
  toasts: [],
  notify: (title, message, tone = 'info') => {
    const id = toastId++
    set({ toasts: [...get().toasts, { id, title, message, tone }] })
    setTimeout(() => get().dismissToast(id), 4500)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  dataRev: 0,
  bumpData: () => set({ dataRev: get().dataRev + 1 }),
  pendingPrompt: null,
  setPendingPrompt: (p) => set({ pendingPrompt: p }),
}))
