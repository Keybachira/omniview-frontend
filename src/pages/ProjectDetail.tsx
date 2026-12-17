import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Plus, Pencil, Trash2, Target, Flag, ShieldAlert, Link2, PenTool, CalendarDays, ListChecks, KanbanSquare,
  Map, LayoutList, X, GanttChart, CalendarRange, Brain, Save,
} from 'lucide-react'
import { CalendarTab, GanttTab } from '../components/ProjectViews'
import { api, daysUntil, fmtDate } from '../lib/api'
import type { Dependency, Milestone, ProjectDetail as PD, Risk, Task } from '../lib/types'
import { useUI } from '../lib/store'
import {
  Badge, Btn, Empty, Field, Input, Modal, Panel, PriorityBadge, PriorityBadge as PB, Progress, Select, STATUS_COLOR,
  STATUS_LABEL, StatusBadge, Textarea,
} from '../components/ui'
import { ProjectFormModal } from './Projects'

interface TaskForm {
  title: string; description: string; status: string; priority: string; assignee: string
  start_date: string; due_date: string; milestone_id: string; progress: number
}
const emptyTask: TaskForm = { title: '', description: '', status: 'todo', priority: 'medium', assignee: '', start_date: '', due_date: '', milestone_id: '', progress: 0 }

function TaskModal({ open, onClose, task, projectId, project, initialStatus, onSaved }: {
  open: boolean; onClose: () => void; task: Task | null; projectId: number; project: PD; initialStatus?: string
  onSaved: (t: Task) => void
}) {
  const notify = useUI((s) => s.notify)
  const [f, setF] = useState<TaskForm>(emptyTask)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [depId, setDepId] = useState('')
  const deps: Dependency[] = project.dependencies.filter((d) => task && d.task_id === task.id)
  const blockedBy: Dependency[] = project.dependencies.filter((d) => task && d.depends_on_task_id === task.id)

  useEffect(() => {
    if (!open) return
    setError(null); setDepId('')
    setF(task ? {
      title: task.title, description: task.description, status: task.status, priority: task.priority, assignee: task.assignee,
      start_date: task.start_date || '', due_date: task.due_date || '', milestone_id: task.milestone_id ? String(task.milestone_id) : '',
      progress: task.progress,
    } : { ...emptyTask, status: initialStatus || 'todo' })
  }, [open, task, initialStatus])

  const submit = async () => {
    if (!f.title.trim()) { setError('O título é obrigatório.'); return }
    if (f.start_date && f.due_date && f.due_date < f.start_date) { setError('O prazo não pode ser anterior ao início.'); return }
    setBusy(true); setError(null)
    const payload = {
      project_id: projectId, title: f.title.trim(), description: f.description, status: f.status as Task['status'], priority: f.priority as Task['priority'],
      assignee: f.assignee.trim(), start_date: f.start_date || null, due_date: f.due_date || null,
      milestone_id: f.milestone_id ? Number(f.milestone_id) : null, progress: f.progress,
    }
    try {
      const saved = task ? await api.updateTask(task.id, payload) : await api.createTask(payload)
      notify(task ? 'Tarefa atualizada' : 'Tarefa criada', saved.title, 'success')
      onSaved(saved)
      onClose()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const addDep = async () => {
    if (!task || !depId) return
    try {
      await api.addDependency(task.id, Number(depId))
      setDepId('')
      notify('Dependência adicionada', undefined, 'success')
      onSaved(task)
    } catch (e) { setError((e as Error).message) }
  }
  const removeDep = async (id: number) => {
    try { await api.removeDependency(id); onSaved(task as Task) } catch (e) { setError((e as Error).message) }
  }
  const set = (k: keyof TaskForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: k === 'progress' ? Number(e.target.value) : e.target.value })

  return (
    <Modal open={open} onClose={onClose} title={task ? 'Editar tarefa' : 'Nova tarefa'} width={640}>
      <div className="space-y-3">
        <Field label="Título *"><Input value={f.title} onChange={set('title')} autoFocus /></Field>
        <Field label="Descrição"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Field label="Estado"><Select value={f.status} onChange={set('status')}>
            <option value="todo">A fazer</option><option value="in_progress">Em progresso</option><option value="blocked">Bloqueado</option><option value="done">Concluído</option>
          </Select></Field>
          <Field label="Prioridade"><Select value={f.priority} onChange={set('priority')}>
            <option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="critical">Crítica</option>
          </Select></Field>
          <Field label="Responsável"><Input value={f.assignee} onChange={set('assignee')} placeholder="Nome" /></Field>
          <Field label="Início"><Input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
          <Field label="Prazo"><Input type="date" value={f.due_date} onChange={set('due_date')} /></Field>
          <Field label="Milestone"><Select value={f.milestone_id} onChange={set('milestone_id')}>
            <option value="">Sem milestone</option>
            {project.milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </Select></Field>
        </div>
        <Field label={`Progresso: ${f.progress}%`}>
          <input type="range" min={0} max={100} step={5} value={f.progress} onChange={set('progress')} className="w-full accent-[#d4ff3f]" />
        </Field>

        {task && (
          <div className="border-t border-ink-700 pt-3 space-y-2">
            <div className="mono-label">Dependências — esta tarefa depende de</div>
            {deps.length === 0 && <div className="text-[11px] text-ink-500">Nenhuma dependência.</div>}
            {deps.map((d) => {
              const pre = project.tasks.find((t) => t.id === d.depends_on_task_id)
              return (
                <div key={d.id} className="flex items-center gap-2 text-xs bg-ink-850 border border-ink-700 px-2 py-1.5">
                  <Link2 size={12} className="text-cyan" />
                  <span className="flex-1 truncate">{pre?.title}</span>
                  {pre && <StatusBadge s={pre.status} />}
                  <button onClick={() => removeDep(d.id)} className="text-ink-500 hover:text-rose cursor-pointer"><X size={13} /></button>
                </div>
              )
            })}
            <div className="flex gap-2">
              <Select value={depId} onChange={(e) => setDepId(e.target.value)} className="text-xs">
                <option value="">Escolher pré-requisito…</option>
                {project.tasks.filter((t) => t.id !== task.id).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </Select>
              <Btn onClick={addDep} disabled={!depId}>Adicionar</Btn>
            </div>
            {blockedBy.length > 0 && (
              <div className="text-[11px] text-ink-400">Bloqueia: {blockedBy.map((d) => project.tasks.find((t) => t.id === d.task_id)?.title).filter(Boolean).join(', ')}</div>
            )}
          </div>
        )}
        {error && <div className="text-xs text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn variant="primary" onClick={submit} disabled={busy}>{busy ? 'A guardar…' : 'Guardar tarefa'}</Btn>
        </div>
      </div>
    </Modal>
  )
}

export default function ProjectDetail() {
  const { id } = useParams()
  const pid = Number(id)
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const [p, setP] = useState<PD | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<'overview' | 'tasks' | 'kanban' | 'roadmap' | 'gantt' | 'calendar'>('overview')
  const [memory, setMemory] = useState('')
  const [savingMem, setSavingMem] = useState(false)
  const [editProject, setEditProject] = useState(false)
  const [taskModal, setTaskModal] = useState<{ open: boolean; task: Task | null; status?: string }>({ open: false, task: null })
  const [delTask, setDelTask] = useState<Task | null>(null)
  const [newMs, setNewMs] = useState({ title: '', due_date: '' })
  const [newObj, setNewObj] = useState({ title: '', target_date: '' })
  const [newRisk, setNewRisk] = useState({ title: '', likelihood: 3, impact: 3, mitigation: '' })
  const [dragId, setDragId] = useState<number | null>(null)

  const load = () => api.project(pid).then((data) => { setP(data); setMemory(data.memory || '') }).catch((e) => setErr(e.message))
  useEffect(() => { setP(null); setErr(null); load() }, [pid])

  const saveMemory = async () => {
    setSavingMem(true)
    try { await api.updateProject(pid, { memory }); notify('Memória do projeto guardada', 'A IA passa a usar esta memória como contexto.', 'success'); bumpData() }
    catch (e) { notify('Erro', (e as Error).message, 'error') } finally { setSavingMem(false) }
  }

  const refresh = () => { load(); bumpData() }

  if (err) return <div className="p-6 text-sm text-rose">Projeto não encontrado: {err}</div>
  if (!p) return <div className="p-6 text-xs text-ink-400">A carregar projeto…</div>

  const done = p.tasks.filter((t) => t.status === 'done').length
  const overdue = p.tasks.filter((t) => t.status !== 'done' && t.due_date && (daysUntil(t.due_date) ?? 0) < 0).length
  const pct = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0
  const dueLeft = daysUntil(p.due_date)
  const board = p.boards[0]

  const setStatus = async (t: Task, status: string) => {
    try { await api.updateTask(t.id, { status: status as Task['status'] }); load(); bumpData() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const confirmDelTask = async () => {
    if (!delTask) return
    try { await api.deleteTask(delTask.id); setDelTask(null); notify('Tarefa apagada', delTask.title, 'info'); refresh() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const addMilestone = async () => {
    if (!newMs.title.trim()) return
    try { await api.create('milestones', { project_id: pid, title: newMs.title.trim(), due_date: newMs.due_date || null }); setNewMs({ title: '', due_date: '' }); refresh() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }
  const addObjective = async () => {
    if (!newObj.title.trim()) return
    try { await api.create('objectives', { project_id: pid, title: newObj.title.trim(), target_date: newObj.target_date || null }); setNewObj({ title: '', target_date: '' }); refresh() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }
  const addRisk = async () => {
    if (!newRisk.title.trim()) return
    try { await api.create('risks', { project_id: pid, ...newRisk, title: newRisk.title.trim() }); setNewRisk({ title: '', likelihood: 3, impact: 3, mitigation: '' }); refresh() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }
  const toggle = async (kind: 'milestones' | 'objectives', item: Milestone | { id: number; status: string }) => {
    await api.update(kind, item.id, { status: item.status === 'done' ? 'open' : 'done' }); refresh()
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="flex items-center gap-2 text-[11px] text-ink-500 mb-3">
        <Link to="/projects" className="flex items-center gap-1 hover:text-acid"><ArrowLeft size={12} /> Projects</Link>
        <span>/</span><span className="text-ink-300">{p.name}</span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{p.name}</h1>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <StatusBadge s={p.status} /><PriorityBadge p={p.priority} />
            {p.category && <Badge color="#a8b2c4">{p.category}</Badge>}
            {p.owners.map((o) => <Badge key={o} color="#d4ff3f">👤 {o}</Badge>)}
          </div>
          {p.description && <p className="text-xs text-ink-400 mt-2 max-w-2xl">{p.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          {board && <Btn onClick={() => nav(`/canvas?board=${board.id}`)}><PenTool size={13} /> Canvas</Btn>}
          <Btn onClick={() => setEditProject(true)}><Pencil size={13} /> Editar</Btn>
          <Btn variant="primary" onClick={() => setTaskModal({ open: true, task: null })}><Plus size={13} /> Tarefa</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        {[
          { l: 'Progresso', v: `${pct}%`, s: `${done}/${p.tasks.length} tarefas` },
          { l: 'Tarefas atrasadas', v: overdue, s: overdue ? 'requer atenção' : 'em dia', danger: overdue > 0 },
          { l: 'Prazo', v: fmtDate(p.due_date), s: dueLeft == null ? 'sem prazo' : dueLeft >= 0 ? `${dueLeft} dias restantes` : `${-dueLeft} dias em atraso`, danger: dueLeft != null && dueLeft < 0 && p.status !== 'completed' },
          { l: 'Orçamento', v: p.budget != null ? `${p.budget.toLocaleString('pt-PT')} €` : '—', s: 'opcional' },
          { l: 'Riscos abertos', v: p.risks.filter((r) => r.status === 'open').length, s: `${p.milestones.filter((m) => m.status === 'done').length}/${p.milestones.length} milestones` },
        ].map((c) => (
          <div key={c.l} className="brutal bg-ink-900 p-3">
            <div className="mono-label mb-1">{c.l}</div>
            <div className={`text-lg font-semibold ${c.danger ? 'text-rose' : 'text-ink-100'}`}>{c.v}</div>
            <div className="text-[10px] text-ink-500 mt-0.5">{c.s}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1 border-b border-ink-700 mb-4">
        {[
          { k: 'overview', l: 'Visão geral', i: LayoutList }, { k: 'tasks', l: 'Lista', i: ListChecks },
          { k: 'kanban', l: 'Kanban', i: KanbanSquare }, { k: 'roadmap', l: 'Roadmap', i: Map },
          { k: 'gantt', l: 'Gantt', i: GanttChart }, { k: 'calendar', l: 'Calendário', i: CalendarRange },
        ].map((t) => (
          <button key={t.k} onClick={() => setTab(t.k as typeof tab)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs border-b-2 -mb-px cursor-pointer transition-colors ${tab === t.k ? 'border-acid text-acid' : 'border-transparent text-ink-400 hover:text-ink-200'}`}>
            <t.i size={13} /> {t.l}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
          <Panel title="Memória do projeto · contexto para a IA" className="xl:col-span-3" action={<Brain size={13} className="text-ink-500" />}>
            <div className="p-3 space-y-2">
              <p className="text-[11px] text-ink-500">Factos, decisões e preferências que o assistente deve lembrar neste projeto. A memória é incluída no contexto do chat e a IA pode propor atualizações (sujeitas a aprovação).</p>
              <Textarea rows={3} value={memory} onChange={(e) => setMemory(e.target.value)} placeholder="Ex.: Decisão de 12/2026 — lançamento adiado para janeiro; cliente prefere entregas semanais." />
              <div className="flex justify-end">
                <Btn variant="primary" onClick={saveMemory} disabled={savingMem || memory === (p.memory || '')}><Save size={12} /> {savingMem ? 'A guardar…' : 'Guardar memória'}</Btn>
              </div>
            </div>
          </Panel>
          <Panel title="Milestones">
            <div className="p-3 space-y-2">
              {p.milestones.length === 0 && <div className="text-[11px] text-ink-500">Sem milestones.</div>}
              {p.milestones.map((m) => {
                const linked = p.tasks.filter((t) => t.milestone_id === m.id)
                const d = daysUntil(m.due_date)
                return (
                  <div key={m.id} className="flex items-start gap-2 bg-ink-850 border border-ink-700 p-2">
                    <input type="checkbox" checked={m.status === 'done'} onChange={() => toggle('milestones', m)} className="mt-0.5 accent-[#d4ff3f]" />
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs ${m.status === 'done' ? 'line-through text-ink-500' : 'text-ink-100'}`}>{m.title}</div>
                      <div className={`text-[10px] ${d != null && d < 0 && m.status !== 'done' ? 'text-rose' : 'text-ink-500'}`}>
                        <CalendarDays size={10} className="inline mr-1" />{fmtDate(m.due_date)} · {linked.filter((t) => t.status === 'done').length}/{linked.length} tarefas
                      </div>
                    </div>
                    <button onClick={() => api.remove('milestones', m.id).then(refresh)} className="text-ink-600 hover:text-rose cursor-pointer"><Trash2 size={12} /></button>
                  </div>
                )
              })}
              <div className="flex gap-1.5 pt-1">
                <Input placeholder="Novo milestone" value={newMs.title} onChange={(e) => setNewMs({ ...newMs, title: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && addMilestone()} className="text-xs" />
                <Input type="date" value={newMs.due_date} onChange={(e) => setNewMs({ ...newMs, due_date: e.target.value })} className="text-xs w-[130px]" />
                <Btn onClick={addMilestone}><Plus size={13} /></Btn>
              </div>
            </div>
          </Panel>

          <Panel title="Objetivos">
            <div className="p-3 space-y-2">
              {p.objectives.length === 0 && <div className="text-[11px] text-ink-500">Sem objetivos definidos.</div>}
              {p.objectives.map((o) => (
                <div key={o.id} className="flex items-start gap-2 bg-ink-850 border border-ink-700 p-2">
                  <input type="checkbox" checked={o.status === 'done'} onChange={() => toggle('objectives', o)} className="mt-0.5 accent-[#d4ff3f]" />
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs ${o.status === 'done' ? 'line-through text-ink-500' : 'text-ink-100'}`}>{o.title}</div>
                    {o.target_date && <div className="text-[10px] text-ink-500"><Target size={10} className="inline mr-1" />{fmtDate(o.target_date)}</div>}
                  </div>
                  <button onClick={() => api.remove('objectives', o.id).then(refresh)} className="text-ink-600 hover:text-rose cursor-pointer"><Trash2 size={12} /></button>
                </div>
              ))}
              <div className="flex gap-1.5 pt-1">
                <Input placeholder="Novo objetivo" value={newObj.title} onChange={(e) => setNewObj({ ...newObj, title: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && addObjective()} className="text-xs" />
                <Input type="date" value={newObj.target_date} onChange={(e) => setNewObj({ ...newObj, target_date: e.target.value })} className="text-xs w-[130px]" />
                <Btn onClick={addObjective}><Plus size={13} /></Btn>
              </div>
            </div>
          </Panel>

          <Panel title="Riscos">
            <div className="p-3 space-y-2">
              {p.risks.length === 0 && <div className="text-[11px] text-ink-500">Sem riscos registados.</div>}
              {p.risks.map((r: Risk) => {
                const score = r.likelihood * r.impact
                return (
                  <div key={r.id} className="bg-ink-850 border border-ink-700 p-2">
                    <div className="flex items-start gap-2">
                      <ShieldAlert size={13} className={score >= 15 ? 'text-rose mt-0.5' : score >= 9 ? 'text-amber mt-0.5' : 'text-ink-400 mt-0.5'} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-ink-100">{r.title}</div>
                        <div className="text-[10px] text-ink-500 font-mono">P{r.likelihood} × I{r.impact} = {score}/25 · {r.status}</div>
                        {r.mitigation && <div className="text-[11px] text-ink-400 mt-1">Mitigação: {r.mitigation}</div>}
                      </div>
                      <button onClick={() => api.remove('risks', r.id).then(refresh)} className="text-ink-600 hover:text-rose cursor-pointer"><Trash2 size={12} /></button>
                    </div>
                  </div>
                )
              })}
              <div className="space-y-1.5 pt-1">
                <Input placeholder="Novo risco" value={newRisk.title} onChange={(e) => setNewRisk({ ...newRisk, title: e.target.value })} className="text-xs" />
                <div className="flex gap-1.5 items-center">
                  <label className="text-[10px] text-ink-400">Prob.</label>
                  <Select value={newRisk.likelihood} onChange={(e) => setNewRisk({ ...newRisk, likelihood: Number(e.target.value) })} className="text-xs w-[54px] py-1">
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                  </Select>
                  <label className="text-[10px] text-ink-400">Impacto</label>
                  <Select value={newRisk.impact} onChange={(e) => setNewRisk({ ...newRisk, impact: Number(e.target.value) })} className="text-xs w-[54px] py-1">
                    {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                  </Select>
                  <Btn onClick={addRisk} className="ml-auto"><Plus size={13} /> Adicionar</Btn>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'tasks' && (
        <Panel title={`Tarefas (${p.tasks.length})`}>
          {p.tasks.length === 0 ? <Empty title="Sem tarefas" hint="Adicione a primeira tarefa." icon={<ListChecks size={26} />} /> : (
            <div className="divide-y divide-ink-800">
              {p.tasks.map((t) => {
                const d = daysUntil(t.due_date)
                const late = t.status !== 'done' && d != null && d < 0
                const deps = p.dependencies.filter((x) => x.task_id === t.id)
                return (
                  <div key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 hover:bg-ink-850 group">
                    <input type="checkbox" checked={t.status === 'done'} onChange={(e) => setStatus(t, e.target.checked ? 'done' : 'todo')} className="accent-[#d4ff3f]" />
                    <div className="flex-1 min-w-[190px]">
                      <div className={`text-[13px] truncate ${t.status === 'done' ? 'line-through text-ink-500' : 'text-ink-100'}`}>{t.title}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-ink-500 flex-wrap">
                        {t.assignee && <span>👤 {t.assignee}</span>}
                        <span className={late ? 'text-rose' : ''}>{t.due_date ? `prazo ${fmtDate(t.due_date)}${late ? ` (${-d!}d atraso)` : ''}` : 'sem prazo'}</span>
                        {deps.length > 0 && <span className="text-cyan flex items-center gap-0.5"><Link2 size={9} /> {deps.length} dep.</span>}
                        {t.progress > 0 && t.status !== 'done' && <span>{t.progress}%</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-auto shrink-0">
                      <Select value={t.status} onChange={(e) => setStatus(t, e.target.value)} className="w-[118px] text-[11px] py-1 opacity-80 group-hover:opacity-100">
                        <option value="todo">A fazer</option><option value="in_progress">Em progresso</option><option value="blocked">Bloqueado</option><option value="done">Concluído</option>
                      </Select>
                      <PB p={t.priority} />
                      <button onClick={() => setTaskModal({ open: true, task: t })} className="text-ink-500 hover:text-acid cursor-pointer" title="Editar"><Pencil size={13} /></button>
                      <button onClick={() => setDelTask(t)} className="text-ink-500 hover:text-rose cursor-pointer" title="Apagar"><Trash2 size={13} /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>
      )}

      {tab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {(['todo', 'in_progress', 'blocked', 'done'] as const).map((col) => {
            const items = p.tasks.filter((t) => t.status === col)
            return (
              <div key={col} onDragOver={(e) => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault()
                  if (dragId == null) return
                  const t = p.tasks.find((x) => x.id === dragId)
                  setDragId(null)
                  if (t && t.status !== col) await setStatus(t, col)
                }}
                className="bg-ink-900 border border-ink-700 min-h-[300px] flex flex-col">
                <div className="flex items-center justify-between px-3 py-2 border-b border-ink-700">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2" style={{ background: STATUS_COLOR[col] }} />
                    <span className="mono-label" style={{ color: STATUS_COLOR[col] }}>{STATUS_LABEL[col]}</span>
                    <span className="font-mono text-[10px] text-ink-500">{items.length}</span>
                  </div>
                  <button onClick={() => setTaskModal({ open: true, task: null, status: col })} className="text-ink-500 hover:text-acid cursor-pointer"><Plus size={14} /></button>
                </div>
                <div className="p-2 space-y-2 flex-1">
                  {items.map((t) => {
                    const late = t.status !== 'done' && t.due_date && (daysUntil(t.due_date) ?? 0) < 0
                    return (
                      <div key={t.id} draggable onDragStart={() => setDragId(t.id)} onDragEnd={() => setDragId(null)}
                        className="brutal brutal-hover bg-ink-850 p-2.5 cursor-grab active:cursor-grabbing">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs text-ink-100 leading-snug">{t.title}</div>
                          <button onClick={() => setTaskModal({ open: true, task: t })} className="text-ink-500 hover:text-acid cursor-pointer shrink-0"><Pencil size={12} /></button>
                        </div>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          <PB p={t.priority} />
                          {t.assignee && <span className="text-[10px] text-ink-400">👤 {t.assignee}</span>}
                          {t.due_date && <span className={`text-[10px] ${late ? 'text-rose' : 'text-ink-500'}`}>{fmtDate(t.due_date)}</span>}
                        </div>
                        {t.progress > 0 && t.status !== 'done' && <div className="mt-2"><Progress value={t.progress} color={STATUS_COLOR[col]} height={3} /></div>}
                      </div>
                    )
                  })}
                  {items.length === 0 && <div className="text-[11px] text-ink-600 text-center py-6 border border-dashed border-ink-700">Arraste tarefas para aqui</div>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === 'roadmap' && <RoadmapTab p={p} />}
      {tab === 'gantt' && <GanttTab p={p} onEdit={(t) => setTaskModal({ open: true, task: t })} />}
      {tab === 'calendar' && <CalendarTab p={p} onEdit={(t) => setTaskModal({ open: true, task: t })} />}

      <ProjectFormModal open={editProject} onClose={() => setEditProject(false)} initial={p}
        onSave={async (data) => { await api.updateProject(pid, data); notify('Projeto atualizado', undefined, 'success'); refresh() }} />
      <TaskModal open={taskModal.open} onClose={() => setTaskModal({ open: false, task: null })} task={taskModal.task}
        initialStatus={taskModal.status} projectId={pid} project={p} onSaved={() => { refresh() }} />
      <Modal open={!!delTask} onClose={() => setDelTask(null)} title="Apagar tarefa" width={400}>
        <p className="text-sm text-ink-300">Apagar <b>{delTask?.title}</b> remove também as suas dependências.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setDelTask(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={confirmDelTask}><Trash2 size={13} /> Apagar</Btn>
        </div>
      </Modal>
    </div>
  )
}

function RoadmapTab({ p }: { p: PD }) {
  const groups = useMemo(() => {
    const map: Record<string, { milestones: Milestone[]; tasks: Task[] }> = {}
    p.milestones.forEach((m) => {
      const k = m.due_date ? m.due_date.slice(0, 7) : 'Sem data'
      ;(map[k] ||= { milestones: [], tasks: [] }).milestones.push(m)
    })
    p.tasks.forEach((t) => {
      const k = t.due_date ? t.due_date.slice(0, 7) : 'Sem data'
      ;(map[k] ||= { milestones: [], tasks: [] }).tasks.push(t)
    })
    return Object.entries(map).sort(([a], [b]) => (a === 'Sem data' ? 1 : b === 'Sem data' ? -1 : a.localeCompare(b)))
  }, [p])

  if (groups.length === 0) return <Panel><Empty title="Roadmap vazio" hint="Defina datas nas tarefas ou milestones para ver o roadmap." icon={<Map size={26} />} /></Panel>

  return (
    <div className="space-y-3">
      {groups.map(([month, g]) => (
        <div key={month} className="flex gap-4">
          <div className="w-[110px] shrink-0 pt-2">
            <div className="font-mono text-xs text-acid">{month === 'Sem data' ? 'SEM DATA' : new Date(`${month}-01T00:00:00`).toLocaleDateString('pt-PT', { month: 'short', year: 'numeric' }).toUpperCase()}</div>
            <div className="h-px bg-ink-700 mt-1" />
          </div>
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {g.milestones.map((m) => {
              const linked = p.tasks.filter((t) => t.milestone_id === m.id)
              const d = linked.filter((t) => t.status === 'done').length
              return (
                <div key={`m${m.id}`} className="brutal bg-ink-900 p-3 border-l-4" style={{ borderLeftColor: '#a78bfa' }}>
                  <div className="flex items-center gap-1.5 mb-1"><Flag size={12} className="text-[#a78bfa]" /><span className="mono-label text-[#a78bfa]">Milestone</span></div>
                  <div className="text-xs text-ink-100 font-medium">{m.title}</div>
                  <div className="text-[10px] text-ink-500 mt-1">{fmtDate(m.due_date)} · {d}/{linked.length} tarefas · {m.status === 'done' ? 'concluído' : 'aberto'}</div>
                  {linked.length > 0 && <div className="mt-2"><Progress value={linked.length ? (d / linked.length) * 100 : 0} height={3} /></div>}
                </div>
              )
            })}
            {g.tasks.map((t) => (
              <div key={`t${t.id}`} className="brutal bg-ink-900 p-3">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5" style={{ background: STATUS_COLOR[t.status] }} /><span className="mono-label" style={{ color: STATUS_COLOR[t.status] }}>{STATUS_LABEL[t.status]}</span></div>
                  <PB p={t.priority} />
                </div>
                <div className={`text-xs ${t.status === 'done' ? 'line-through text-ink-500' : 'text-ink-100'}`}>{t.title}</div>
                <div className="text-[10px] text-ink-500 mt-1">{fmtDate(t.due_date)} {t.assignee ? `· 👤 ${t.assignee}` : ''}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

