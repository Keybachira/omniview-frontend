import type {
  AiStatus, AiProviderAccount, AiProviderModel, AiRouting, AiUsageSummary, AppNotification, Attachment, Automation, AutomationRun, Board, BoardData, CanvasEdge, CanvasNode,
  CanvasPlan, ChartData, KnowledgeSearch, KnowledgeStatus, Note, OverviewData, Project, ProjectDetail, Proposal,
  Settings, Task, InsightResult, WorkspaceDirectory, WorkspaceStatus, LocalProject, LocalDetail, LocalScanSummary,
  ProjectAnalysis, LocalChange, LocalSyncResult, LocalDashboardData, WorkspaceLog, LocalReport,
} from './types'

export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  if (!res.ok) {
    let msg = `Erro ${res.status}`
    let code: string | undefined
    try {
      const body = await res.json()
      msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
      code = body.code
    } catch { /* ignore */ }
    throw new ApiError(res.status, msg, code)
  }
  return res.json() as Promise<T>
}

const body = (data: unknown) => JSON.stringify(data)

export const api = {
  // Projects
  projects: () => req<Project[]>('/api/projects'),
  project: (id: number) => req<ProjectDetail>(`/api/projects/${id}`),
  createProject: (data: Partial<Project>) => req<Project>('/api/projects', { method: 'POST', body: body(data) }),
  updateProject: (id: number, data: Partial<Project>) => req<Project>(`/api/projects/${id}`, { method: 'PATCH', body: body(data) }),
  deleteProject: (id: number) => req<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),

  // Tasks
  tasks: (params: Record<string, string | number | undefined> = {}) => {
    const q = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)) })
    const s = q.toString()
    return req<Task[]>(`/api/tasks${s ? `?${s}` : ''}`)
  },
  createTask: (data: Partial<Task>) => req<Task>('/api/tasks', { method: 'POST', body: body(data) }),
  updateTask: (id: number, data: Partial<Task>) => req<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: body(data) }),
  deleteTask: (id: number) => req<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),
  addDependency: (task_id: number, depends_on_task_id: number) =>
    req(`/api/dependencies`, { method: 'POST', body: body({ task_id, depends_on_task_id }) }),
  removeDependency: (id: number) => req(`/api/dependencies/${id}`, { method: 'DELETE' }),

  // Generic extras (milestones, objectives, risks)
  create: <T>(kind: string, data: unknown) => req<T>(`/api/${kind}`, { method: 'POST', body: body(data) }),
  update: <T>(kind: string, id: number, data: unknown) => req<T>(`/api/${kind}/${id}`, { method: 'PATCH', body: body(data) }),
  remove: (kind: string, id: number) => req<{ ok: boolean }>(`/api/${kind}/${id}`, { method: 'DELETE' }),

  // Boards
  boards: () => req<Board[]>('/api/boards'),
  board: (id: number) => req<BoardData>(`/api/boards/${id}`),
  createBoard: (data: { name: string; project_id?: number | null }) => req<Board>('/api/boards', { method: 'POST', body: body(data) }),
  deleteBoard: (id: number) => req<{ ok: boolean }>(`/api/boards/${id}`, { method: 'DELETE' }),
  saveNode: (boardId: number, n: Partial<CanvasNode>) =>
    req(`/api/boards/${boardId}/nodes/${n.id}`, { method: 'PUT', body: body(n) }),
  deleteNode: (boardId: number, id: string) => req(`/api/boards/${boardId}/nodes/${id}`, { method: 'DELETE' }),
  saveEdge: (boardId: number, e: Partial<CanvasEdge>) =>
    req(`/api/boards/${boardId}/edges/${e.id}`, { method: 'PUT', body: body(e) }),
  deleteEdge: (boardId: number, id: string) => req(`/api/boards/${boardId}/edges/${id}`, { method: 'DELETE' }),
  syncBoard: (boardId: number, nodes: CanvasNode[], edges: CanvasEdge[]) =>
    req<{ ok: boolean }>(`/api/boards/${boardId}/sync`, { method: 'PUT', body: body({ nodes, edges }) }),
  planCanvas: (boardId: number, data: { command: string; project_id?: number | null; selection?: string[] }) =>
    req<CanvasPlan>(`/api/boards/${boardId}/ai/plan`, { method: 'POST', body: body(data) }),
  applyPlan: (boardId: number, plan: CanvasPlan) =>
    req<{ ok: boolean; board: BoardData }>(`/api/boards/${boardId}/ai/apply`, { method: 'POST', body: body(plan) }),

  // Analytics, insights, events
  overview: () => req<OverviewData>('/api/analytics/overview'),
  chart: (metric: string, projectId?: number | null) =>
    req<ChartData>(`/api/analytics/chart?metric=${encodeURIComponent(metric)}${projectId ? `&project_id=${projectId}` : ''}`),
  insights: (force = false) => req<InsightResult>(`/api/insights?force=${force}`),
  events: (limit = 80) => req<{ id: number; type: string; entity: string; entity_id: string; message: string; created_at: string }[]>(`/api/events?limit=${limit}`),

  // Notes
  notes: (q = '') => req<Note[]>(`/api/notes${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createNote: (data: Partial<Note>) => req<Note>('/api/notes', { method: 'POST', body: body(data) }),
  updateNote: (id: number, data: Partial<Note>) => req<Note>(`/api/notes/${id}`, { method: 'PATCH', body: body(data) }),
  deleteNote: (id: number) => req<{ ok: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  // AI
  aiStatus: () => req<AiStatus>('/api/ai/status'),
  aiProvidersMeta: () => req<{ vault_available: boolean; providers: { kind: string; label: string; default_base_url: string; needs_key: boolean }[]; function_keys: { key: string; label: string }[] }>('/api/ai/providers/meta'),
  aiProviders: () => req<AiProviderAccount[]>('/api/ai/providers'),
  aiProvider: (id: number) => req<AiProviderAccount>(`/api/ai/providers/${id}`),
  createAiProvider: (data: Record<string, unknown>) => req<AiProviderAccount>('/api/ai/providers', { method: 'POST', body: body(data) }),
  updateAiProvider: (id: number, data: Record<string, unknown>) => req<AiProviderAccount>(`/api/ai/providers/${id}`, { method: 'PATCH', body: body(data) }),
  deleteAiProvider: (id: number) => req<{ ok: boolean }>(`/api/ai/providers/${id}`, { method: 'DELETE' }),
  testAiProvider: (id: number) => req<{ ok: boolean; error: string | null; latency_ms: number; status: string }>(`/api/ai/providers/${id}/test`, { method: 'POST' }),
  aiProviderModels: (id: number, refresh = false) => req<AiProviderModel[]>(`/api/ai/providers/${id}/models${refresh ? '?refresh=true' : ''}`),
  aiAllModels: (providerId?: number) => req<AiProviderModel[]>(`/api/ai/models${providerId ? `?provider_id=${providerId}` : ''}`),
  aiRouting: () => req<Record<string, AiRouting>>('/api/ai/routing'),
  saveAiRouting: (key: string, data: Record<string, unknown>) => req<AiRouting>(`/api/ai/routing/${key}`, { method: 'PUT', body: body(data) }),
  aiProjectRouting: (projectId: number) => req<Record<string, { provider_id: number | null; model_id: string }>>(`/api/ai/routing/project/${projectId}`),
  saveAiProjectRouting: (projectId: number, key: string, data: { provider_id: number | null; model_id: string }) => req<{ project_id: number; function_key: string; provider_id: number | null; model_id: string }>(`/api/ai/routing/project/${projectId}/${key}`, { method: 'PUT', body: body(data) }),
  aiUsage: (days = 30) => req<AiUsageSummary>(`/api/ai/usage?days=${days}`),
  settings: () => req<Settings>('/api/settings'),
  saveSettings: (data: Partial<Settings>) => req<Settings>('/api/settings', { method: 'PUT', body: body(data) }),
  conversations: () => req<{ id: number; title: string; project_id: number | null; updated_at: string }[]>('/api/conversations'),
  conversation: (id: number) => req<{ id: number; messages: { id: number; role: string; content: string }[]; proposals: Proposal[] }>(`/api/conversations/${id}`),
  deleteConversation: (id: number) => req(`/api/conversations/${id}`, { method: 'DELETE' }),

  // Backup
  exportAll: () => req<Record<string, unknown>>('/api/export'),
  importAll: (data: unknown) => req<{ ok: boolean }>('/api/import', { method: 'POST', body: body(data) }),

  // --- Sprint 2: diagrams ---
  exportBoard: (id: number) => req<Record<string, unknown>>(`/api/boards/${id}/export`),
  importBoard: (data: unknown) => req<{ board: Board; imported_nodes: number; imported_edges: number }>('/api/boards/import', { method: 'POST', body: body(data) }),

  // --- Sprint 2: AI proposals & tools ---
  proposals: (status?: string) => req<Proposal[]>(`/api/ai/proposals${status ? `?status=${status}` : ''}`),
  approveProposal: (id: number) => req<{ proposal: Proposal }>(`/api/ai/proposals/${id}/approve`, { method: 'POST' }),
  rejectProposal: (id: number) => req<{ proposal: Proposal }>(`/api/ai/proposals/${id}/reject`, { method: 'POST' }),

  // --- Sprint 2: knowledge intelligence ---
  knowledgeStatus: () => req<KnowledgeStatus>('/api/knowledge/status'),
  knowledgeSearch: (q: string, projectId?: number | null) =>
    req<KnowledgeSearch>(`/api/knowledge/search?q=${encodeURIComponent(q)}${projectId ? `&project_id=${projectId}` : ''}`),
  reindexKnowledge: () => req<{ notes: number; chunks: number; embedded: number; model: string; error: string | null }>('/api/knowledge/reindex', { method: 'POST' }),
  files: () => req<Attachment[]>('/api/knowledge/files'),
  uploadFile: async (file: File, projectId?: number | null, title?: string) => {
    const fd = new FormData()
    fd.append('file', file)
    if (projectId) fd.append('project_id', String(projectId))
    if (title) fd.append('title', title)
    const res = await fetch('/api/knowledge/upload', { method: 'POST', body: fd })
    if (!res.ok) {
      let msg = `Erro ${res.status}`
      try { const j = await res.json(); msg = typeof j.detail === 'string' ? j.detail : msg } catch { /* ignore */ }
      throw new ApiError(res.status, msg)
    }
    return res.json() as Promise<{ note: Note; attachment: Attachment; text_extracted: boolean; indexed: { chunks: number; embedded: number; error: string | null } }>
  },

  // --- Sprint 2: automations & notifications ---
  automations: () => req<Automation[]>('/api/automations'),
  automationsMeta: () => req<{ conditions: Record<string, string>; actions: Record<string, string> }>('/api/automations/meta'),
  createAutomation: (data: Record<string, unknown>) => req<Automation>('/api/automations', { method: 'POST', body: body(data) }),
  updateAutomation: (id: number, data: Record<string, unknown>) => req<Automation>(`/api/automations/${id}`, { method: 'PATCH', body: body(data) }),
  deleteAutomation: (id: number) => req<{ ok: boolean }>(`/api/automations/${id}`, { method: 'DELETE' }),
  runAutomation: (id: number) => req<{ automation_id: number; status: string; alerts: number; created?: number; message: string; items?: string[] }>(`/api/automations/${id}/run`, { method: 'POST' }),
  automationRuns: (id: number) => req<AutomationRun[]>(`/api/automations/${id}/runs`),
  allAutomationRuns: () => req<AutomationRun[]>('/api/automation-runs'),
  notifications: () => req<AppNotification[]>('/api/notifications'),
  readNotification: (id: number) => req<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'POST' }),
  readAllNotifications: () => req<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  deleteNotification: (id: number) => req<{ ok: boolean }>(`/api/notifications/${id}`, { method: 'DELETE' }),

  // --- Sprint 3: workspace connection & local projects ---
  workspaceStatus: () => req<WorkspaceStatus>('/api/workspace/status'),
  completeOnboarding: () => req<WorkspaceStatus>('/api/workspace/onboarding/complete', { method: 'POST' }),
  directories: () => req<WorkspaceDirectory[]>('/api/workspace/directories'),
  pickDirectory: () => req<{ path: string | null; cancelled: boolean }>('/api/workspace/pick-directory', { method: 'POST' }),
  addDirectory: (path: string, label = '') => req<WorkspaceDirectory>('/api/workspace/directories', { method: 'POST', body: body({ path, label }) }),
  updateDirectory: (id: number, data: { enabled?: boolean; label?: string }) => req<WorkspaceDirectory>(`/api/workspace/directories/${id}`, { method: 'PATCH', body: body(data) }),
  deleteDirectory: (id: number) => req<{ ok: boolean; path: string }>(`/api/workspace/directories/${id}`, { method: 'DELETE' }),
  scanDirectory: (id: number) => req<{ scan: LocalScanSummary; projects: LocalProject[] }>(`/api/workspace/directories/${id}/scan`, { method: 'POST' }),
  scanAll: () => req<{ results: LocalScanSummary[]; errors: { directory_id: number; path: string; error: string }[]; projects: LocalProject[]; watching: string[] }>('/api/workspace/scan', { method: 'POST' }),
  workspaceLogs: (limit = 100) => req<WorkspaceLog[]>(`/api/workspace/logs?limit=${limit}`),

  localMeta: () => req<{ diagram_kinds: Record<string, string>; stalled_days_default: number }>('/api/local/meta'),
  localDashboard: (stalledDays = 30) => req<LocalDashboardData>(`/api/local/dashboard?stalled_days=${stalledDays}`),
  localProjects: (params: { directory_id?: number; include_ignored?: boolean; imported?: number; q?: string } = {}) => {
    const q = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)) })
    const s = q.toString()
    return req<LocalProject[]>(`/api/local/projects${s ? `?${s}` : ''}`)
  },
  localProject: (id: number) => req<LocalDetail>(`/api/local/projects/${id}`),
  importLocal: (ids: number[], analyze = true) => req<{ imported: number; results: { local_id: number; project_id?: number; already_imported?: boolean; error?: string }[] }>('/api/local/projects/import', { method: 'POST', body: body({ ids, analyze }) }),
  analyzeLocal: (id: number) => req<{ analysis: ProjectAnalysis }>(`/api/local/projects/${id}/analyze`, { method: 'POST' }),
  refreshLocal: (id: number) => req<{ project: LocalDetail; analysis: ProjectAnalysis }>(`/api/local/projects/${id}/refresh`, { method: 'POST' }),
  localAnalysis: (id: number) => req<{ analysis: ProjectAnalysis | null }>(`/api/local/projects/${id}/analysis`),
  localChanges: (id: number, limit = 100) => req<LocalChange[]>(`/api/local/projects/${id}/changes?limit=${limit}`),
  clearLocalChanges: (id: number) => req<{ ok: boolean; removed: number }>(`/api/local/projects/${id}/changes`, { method: 'DELETE' }),
  syncLocal: (id: number) => req<LocalSyncResult>(`/api/local/projects/${id}/sync`, { method: 'POST' }),
  ignoreLocal: (id: number, ignored: boolean) => req<LocalProject>(`/api/local/projects/${id}/ignore`, { method: 'POST', body: body({ ignored }) }),
  unlinkLocal: (id: number) => req<{ ok: boolean; removed_project_id: number | null; local_id: number; path: string }>(`/api/local/projects/${id}/unlink`, { method: 'POST' }),
  localCanvasPlan: (id: number, kind: string, boardId?: number) =>
    req<{ board: Board; plan: CanvasPlan }>(`/api/local/projects/${id}/canvas/plan`, { method: 'POST', body: body({ kind, board_id: boardId ?? null }) }),
  localDuplicates: () => req<{ groups: { hash: string; size: number; copies: number; projects: number; files: { local_project_id: number; project_name: string; path: string; size: number }[] }[]; total_groups: number; analyzed_projects_with_files: number; note: string }>('/api/local/duplicates'),
}

export const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—'
  const dt = new Date(d.length <= 10 ? `${d}T00:00:00` : d)
  if (Number.isNaN(dt.getTime())) return d
  return dt.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: '2-digit' })
}

export const daysUntil = (d: string | null | undefined): number | null => {
  if (!d) return null
  const target = new Date(`${d.slice(0, 10)}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

export const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-3)}`
