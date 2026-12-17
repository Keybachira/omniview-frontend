export type Priority = 'low' | 'medium' | 'high' | 'critical'
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

export interface Project {
  id: number
  name: string
  description: string
  category: string
  owners: string[]
  status: ProjectStatus
  priority: Priority
  start_date: string | null
  due_date: string | null
  budget: number | null
  memory?: string
  source_type?: string
  source_path?: string | null
  discovered_id?: number | null
  created_at: string
  updated_at: string
  task_total?: number
  task_done?: number
  task_overdue?: number
}

export interface Task {
  id: number
  project_id: number
  title: string
  description: string
  status: TaskStatus
  priority: Priority
  assignee: string
  start_date: string | null
  due_date: string | null
  milestone_id: number | null
  progress: number
  created_at: string
  updated_at: string
  completed_at: string | null
  project_name?: string
}

export interface Milestone {
  id: number
  project_id: number
  title: string
  due_date: string | null
  status: 'open' | 'done'
}

export interface Objective {
  id: number
  project_id: number
  title: string
  description: string
  target_date: string | null
  status: 'open' | 'done'
}

export interface Risk {
  id: number
  project_id: number
  title: string
  likelihood: number
  impact: number
  mitigation: string
  status: 'open' | 'mitigated' | 'closed'
}

export interface Dependency {
  id: number
  task_id: number
  depends_on_task_id: number
}

export interface ProjectDetail extends Project {
  tasks: Task[]
  dependencies: Dependency[]
  milestones: Milestone[]
  objectives: Objective[]
  risks: Risk[]
  boards: Board[]
  local?: ProjectLocalLink | null
}

// --- Sprint 3: Local project discovery ---
export interface ProjectLocalLink {
  discovered: LocalProject
  analysis: ProjectAnalysis | null
  changes: LocalChange[]
}

export interface WorkspaceDirectory {
  id: number
  path: string
  label: string
  enabled: boolean
  exists: boolean
  watching: boolean
  created_at: string
  last_scan_at: string | null
  project_count: number
  imported_count: number
}

export interface WorkspaceStatus {
  onboarding_done: boolean
  needs_onboarding: boolean
  directories: number
  discovered_projects: number
  imported_projects: number
  watching: number
}

export interface LocalModule {
  name: string
  path: string
  kind?: string
  files?: number
  markers?: string[]
  frameworks?: string[]
  app_type?: string
}

export interface LocalAnalysisSummary {
  id: number
  status: 'pending' | 'running' | 'done' | 'error' | string
  stage: string
  progress: number
  updated_at: string
  error?: string
  issue_count?: number
  has_tests?: boolean
  test_frameworks?: string[]
  architecture?: string
}

export interface LocalProject {
  id: number
  directory_id: number
  directory_label?: string
  name: string
  path: string
  rel_path: string
  markers: string[]
  languages: string[]
  frameworks: string[]
  technologies: string[]
  app_type: string
  description: string
  readme_path: string
  readme_excerpt: string
  configs: string[]
  structure: Record<string, unknown>
  modules: LocalModule[]
  is_monorepo: boolean
  parent_project_id: number | null
  git_present: boolean
  git_branch: string
  git_last_commit_at: string | null
  git_last_commit_msg: string
  ignored: boolean
  imported_project_id: number | null
  analysis_status: 'pending' | 'running' | 'done' | 'error' | string
  fingerprint: string
  file_count: number
  dir_count: number
  last_modified_at: string | null
  discovered_at: string
  updated_at: string
  exists: boolean
  project: { id: number; name: string; status: string; priority: string; due_date: string | null; task_total?: number; task_done?: number; task_overdue?: number } | null
  analysis: LocalAnalysisSummary | null
  changes_count: number
}

export interface LocalIssue {
  severity: 'warning' | 'info' | 'critical' | string
  title: string
  detail: string
  evidence: string
}

export interface LocalSuggestion {
  title: string
  detail: string
  basis?: string
}

export interface LocalScript {
  name: string
  command: string
  source: string
}

export interface LocalReport {
  generated_at: string
  local_project_id: number
  project_id: number | null
  name: string
  path: string
  app_type: string
  summary: string
  architecture: { pattern: string; confidence: string; kind: string; evidence: string[]; note: string }
  stack: { languages: { name: string; files: number }[]; frameworks: string[]; technologies: string[]; ecosystems: string[] }
  structure: {
    file_count: number; dir_count: number; total_size: number; truncated: boolean; snapshot_files: number; snapshot_truncated: boolean
    language_counts: Record<string, number>
    top_level: { name: string; files: number; size: number }[]
    tree_lines: string[]
  }
  modules: LocalModule[]
  dependencies: {
    total: number; prod: number; dev: number; truncated: boolean
    by_ecosystem: { ecosystem: string; total: number; prod: number; dev: number; items: { name: string; version: string; dev: boolean }[] }[]
  }
  docs: { readme_present: boolean; readme_path: string; readme_excerpt: string; documents: { path: string; size: number }[] }
  scripts: { items: LocalScript[]; note: string }
  tests: { has_tests: boolean; frameworks: string[]; test_files_count: number; examples: string[]; note: string }
  build: { tools: string[]; config_files: string[]; scripts: LocalScript[]; note: string }
  git: { present: boolean; branch: string; last_commit_at: string | null; last_commit_msg: string; dirty_count: number | null; commit_count: number | null; read_only: boolean }
  facts?: { file_count: number; dir_count: number; description?: string }
  issues: LocalIssue[]
  suggestions: LocalSuggestion[]
  limits: Record<string, unknown>
}

export interface ProjectAnalysis {
  id: number
  local_project_id: number
  project_id: number | null
  status: 'pending' | 'running' | 'done' | 'error' | string
  stage: string
  progress: number
  report: LocalReport | Record<string, never>
  error: string
  is_current: number
  created_at: string
  updated_at: string
}

export interface LocalChange {
  id: number
  local_project_id: number
  change_type: 'added' | 'modified' | 'removed' | string
  kind: 'file' | 'directory' | string
  path: string
  is_config: boolean
  is_structural: boolean
  hash_before: string
  hash_after: string
  size: number
  source: 'watch' | 'manual' | string
  summary: string
  detected_at: string
  project_name?: string
  project_path?: string
}

export interface LocalDetail extends LocalProject {
  analysis: ProjectAnalysis | null
  changes: LocalChange[]
}

export interface LocalSyncResult {
  initialized: boolean
  added: number
  modified: number
  removed: number
  snapshot_files: number
  truncated: boolean
  changes: { change_type: string; kind: string; path: string }[]
}

export interface LocalScanSummary {
  directory_id: number
  path: string
  scanned: number
  found: number
  new: number
  updated: number
  removed: number
  truncated?: boolean
}

export interface LocalDashboardProject {
  id: number
  name: string
  description: string
  category: string
  status: ProjectStatus
  priority: Priority
  due_date?: string | null
  source_type: string
  source_path: string | null
  updated_at: string
  management: {
    task_total: number; task_done: number; task_overdue: number; progress: number
    next_due: string | null; milestones_total: number; milestones_open: number; next_milestone: string | null
  }
  code: DashboardLocal | null
  problem_count: number
  has_problems: boolean
  inactive_days: number | null
}

export interface DashboardLocal {
  id: number; name: string; path: string; directory_id: number; directory_path: string; rel_path: string
  app_type: string; languages: string[]; frameworks: string[]; technologies: string[]; markers: string[]
  is_monorepo: boolean; modules_count: number; file_count: number; git_present: boolean; git_branch: string
  git_last_commit_at: string | null; last_modified_at: string | null; description: string
  imported_project_id: number | null; imported_project: { id: number; name: string; status: string; priority: string; due_date: string | null } | null
  analysis_status: string; analysis: { id: number; status: string; stage: string; progress: number; updated_at: string } | null
  analysis_summary: string; architecture: string; architecture_confidence: string; has_tests: boolean
  issues_count: number; issues: LocalIssue[]; suggestions_count: number
  last_activity_at: string | null; last_activity_source: string; inactive_days: number | null
  preview: boolean; changes_count: number; last_change_summary: string
}

export interface LocalDashboardData {
  generated_at: string
  stalled_days: number
  kpi: {
    discovered_projects: number; imported_projects: number; active_projects: number; management_projects: number
    recent_active_projects: number; stalled_projects: number; projects_with_problems: number; directories: number
    changes_last_7d: number; analyses_done: number; analyses_running: number; analyses_pending: number; analyses_error: number
  }
  tech_counts: { name: string; count: number }[]
  language_counts: { name: string; count: number }[]
  directory_distribution: {
    id: number; path: string; label: string; enabled: boolean; exists: boolean; watching: boolean; last_scan_at: string | null
    projects: number; imported: number; analysis_status: Record<string, number>
  }[]
  analysis_status: Record<string, number>
  projects: LocalDashboardProject[]
  local_projects: DashboardLocal[]
  stalled: { kind: string; id: number; name: string; path: string | null; last_activity_at: string | null; inactive_days: number | null; imported_project_id: number | null }[]
  problems: { kind?: string; id: number; name: string; issue_count?: number; issues?: LocalIssue[]; imported_project_id: number | null; path?: string; analysis_status?: string; issues_count?: number }[]
  recent_changes: LocalChange[]
}

export interface WorkspaceLog {
  id: number
  action: string
  target: string
  detail: string
  created_at: string
}

export interface Board {
  id: number
  workspace_id: number
  name: string
  project_id: number | null
  created_at: string
  updated_at: string
}

export interface CanvasNodeData {
  text?: string
  title?: string
  color?: string
  metric?: string
  status?: string
  priority?: string
  taskId?: number
  due_date?: string | null
  projectId?: number
  [key: string]: unknown
}

export interface CanvasNode {
  id: string
  board_id: number
  type: string
  x: number
  y: number
  width: number
  height: number
  data: CanvasNodeData
  z: number
}

export interface CanvasEdge {
  id: string
  board_id: number
  source: string
  target: string
  label: string
  data: Record<string, unknown> | null
}

export interface BoardData {
  board: Board
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

export interface Note {
  id: number
  workspace_id: number
  project_id: number | null
  title: string
  content: string
  kind: 'note' | 'idea' | 'link' | 'doc'
  url: string
  tags: string[]
  created_at: string
  updated_at: string
}

export interface Insight {
  id: string
  kind: 'fact' | 'estimate' | 'forecast'
  severity: 'critical' | 'warning' | 'opportunity' | 'info'
  category: string
  title: string
  detail: string
  reason: string
  evidence: Record<string, unknown>[]
  project_id: number | null
}

export interface InsightResult {
  generated_at: string
  data_version: string
  cached?: boolean
  summary: {
    projects: number
    active_projects: number
    open_tasks: number
    done_tasks: number
    overdue_tasks: number
    counts: Record<string, number>
    kinds: Record<string, number>
  }
  findings: Insight[]
}

export interface OverviewData {
  kpi: {
    projects: number
    active_projects: number
    open_tasks: number
    done_tasks: number
    overdue_tasks: number
    due_this_week: number
    completion_rate: number
  }
  charts: {
    task_status: { name: string; value: number }[]
    task_priority: { name: string; value: number }[]
    weekly_completed: { name: string; value: number }[]
    project_progress: { name: string; value: number }[]
    project_status: { name: string; value: number }[]
  }
  projects: { id: number; name: string; status: ProjectStatus; priority: Priority; due_date: string | null; total: number; done: number }[]
}

export interface ChartData {
  metric: string
  title: string
  series: Record<string, unknown>[]
}

export interface AiStatus {
  connected: boolean
  url: string
  models: { name: string; size: number; capabilities: string[] }[]
  configured_model: string
  error: string | null
  provider_id?: number
  provider_kind?: string
  provider_name?: string
  embed_model?: string
}

export interface AiProviderAccount {
  id: number
  kind: string
  name: string
  base_url: string
  enabled: boolean
  config: Record<string, unknown>
  secret_hint: string
  has_secret: boolean
  created_at: string
  updated_at: string
  last_tested_at: string | null
  last_status: string
  last_error: string
  last_latency_ms: number | null
}

export interface AiProviderModel {
  id: number
  provider_id: number
  model_id: string
  display_name: string
  capabilities: string[]
  context_window: number | null
  supports_images: boolean
  supports_tools: boolean
  available: boolean
  last_seen_at: string
}

export interface AiRouting {
  function_key: string
  provider_id: number | null
  provider_name: string | null
  provider_kind: string | null
  model_id: string
  fallback_provider_id: number | null
  fallback_provider_name: string | null
  fallback_model_id: string
  timeout_seconds: number
  max_tokens: number | null
  params: Record<string, unknown>
  updated_at: string
}

export interface AiUsageSummary {
  total_calls: number
  total_tokens: number
  errors: number
  by_provider: Record<string, { calls: number; tokens_in: number; tokens_out: number; errors: number; latency_ms: number; provider_name: string; provider_kind: string }>
}

export interface CanvasPlan {
  plan_id: string
  kind: string
  command: string
  summary: string
  creates: CanvasNode[]
  moves: { id: string; x: number; y: number }[]
  edges: CanvasEdge[]
  notes: string
}

export interface Settings {
  ollama_url: string
  model: string
  temperature: number
  num_ctx: number
  monitoring_enabled: boolean
  embed_model: string
}

// --- Sprint 2 ---
export interface Automation {
  id: number
  name: string
  trigger_type: 'condition' | 'schedule'
  config: Record<string, unknown>
  action_type: 'notify' | 'create_task'
  action_config: Record<string, unknown>
  enabled: boolean
  last_run_at: string | null
  created_at: string
  updated_at: string
  last_run?: { status: string; message: string; created_at: string } | null
}

export interface AutomationRun {
  id: number
  automation_id: number
  automation_name?: string
  status: string
  message: string
  data: { alerts?: string[] }
  created_at: string
}

export interface AppNotification {
  id: number
  title: string
  message: string
  severity: 'info' | 'warning' | 'critical' | 'opportunity' | string
  source: string
  read: number
  created_at: string
}

export interface Proposal {
  id: number
  conversation_id: number | null
  tool: string
  arguments: Record<string, unknown>
  summary: string
  status: 'pending' | 'approved' | 'rejected' | 'failed'
  result: string
  created_at: string
  decided_at: string | null
}

export interface KnowledgeStatus {
  notes: number
  chunks: number
  embedded_chunks: number
  files: number
  embed_model: string
  semantic_ready: boolean
}

export interface KnowledgeResult {
  note_id: number
  title: string
  kind: string
  project_id: number | null
  snippet: string
  content: string
  score: number
  method?: 'semantic' | 'keyword'
}

export interface KnowledgeSearch {
  mode: 'semantic' | 'keyword' | 'none'
  results: KnowledgeResult[]
  note: string
}

export interface Attachment {
  id: number
  note_id: number
  filename: string
  stored_name: string
  mime: string
  size: number
  created_at: string
  note_title?: string
}

export interface ChatSource {
  index: number
  note_id: number
  title: string
  kind: string
  method: string
  score: number
  snippet: string
}

export interface ChatToolTrace {
  tool: string
  arguments: Record<string, unknown>
  status: string
  summary?: string
  proposal_id?: number
}
