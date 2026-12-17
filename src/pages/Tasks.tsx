import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListChecks, Pencil, Search, Trash2, Plus, X } from 'lucide-react'
import { api, daysUntil, fmtDate } from '../lib/api'
import type { Project, Task } from '../lib/types'
import { useUI } from '../lib/store'
import { Badge, Btn, Empty, Field, Input, Modal, PageHeader, Panel, PriorityBadge, Select, StatusBadge, Textarea } from '../components/ui'

export default function Tasks() {
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const dataRev = useUI((s) => s.dataRev)
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [q, setQ] = useState('')
  const [projectId, setProjectId] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [edit, setEdit] = useState<Task | null>(null)
  const [del, setDel] = useState<Task | null>(null)

  const load = () => {
    api.tasks({ q: q || undefined, project_id: projectId || undefined, status: status || undefined }).then(setTasks).catch((e) => notify('Erro', e.message, 'error'))
    api.projects().then(setProjects).catch(() => {})
  }
  useEffect(() => { load() }, [q, projectId, status, dataRev])

  const filtered = useMemo(() => (tasks || []).filter((t) => !priority || t.priority === priority), [tasks, priority])

  const quickStatus = async (t: Task, s: string) => {
    try { await api.updateTask(t.id, { status: s as Task['status'] }); load(); bumpData() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const confirmDel = async () => {
    if (!del) return
    try { await api.deleteTask(del.id); notify('Tarefa apagada', del.title, 'info'); setDel(null); load(); bumpData() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Tasks" subtitle="Todas as tarefas de todos os projetos.">
        <Btn variant="primary" onClick={() => setEdit({ id: 0, project_id: projects[0]?.id || 0, title: '', description: '', status: 'todo', priority: 'medium', assignee: '', start_date: null, due_date: null, milestone_id: null, progress: 0, created_at: '', updated_at: '', completed_at: null } as Task)}
          disabled={projects.length === 0} title={projects.length === 0 ? 'Crie um projeto primeiro' : ''}>
          <Plus size={13} /> Nova tarefa
        </Btn>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar tarefas…" className="pl-8 w-[180px]" />
        </div>
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-[150px]">
          <option value="">Todos os projetos</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-[135px]">
          <option value="">Todos os estados</option><option value="todo">A fazer</option><option value="in_progress">Em progresso</option>
          <option value="blocked">Bloqueado</option><option value="done">Concluído</option>
        </Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-[140px]">
          <option value="">Todas as prioridades</option><option value="critical">Crítica</option><option value="high">Alta</option><option value="medium">Média</option><option value="low">Baixa</option>
        </Select>
        <span className="ml-auto font-mono text-[10px] text-ink-500">{filtered.length} tarefa(s)</span>
      </div>

      {!tasks && <div className="text-xs text-ink-400">A carregar…</div>}
      {tasks && filtered.length === 0 && <Panel><Empty title="Sem tarefas" hint="Crie tarefas dentro de um projeto ou aqui." icon={<ListChecks size={26} />} /></Panel>}

      {tasks && filtered.length > 0 && (
        <Panel>
          <div className="divide-y divide-ink-800">
            {filtered.map((t) => {
              const late = t.status !== 'done' && t.due_date && (daysUntil(t.due_date) ?? 0) < 0
              return (
                <div key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 hover:bg-ink-850 group">
                  <input type="checkbox" checked={t.status === 'done'} onChange={(e) => quickStatus(t, e.target.checked ? 'done' : 'todo')} className="accent-[#d4ff3f]" />
                  <div className="flex-1 min-w-[190px]">
                    <div className={`text-[13px] truncate ${t.status === 'done' ? 'line-through text-ink-500' : 'text-ink-100'}`}>{t.title}</div>
                    <div className="flex items-center gap-2 text-[10px] text-ink-500 mt-0.5 flex-wrap">
                      <Link to={`/projects/${t.project_id}`} className="text-ink-400 hover:text-acid">↗ {t.project_name}</Link>
                      {t.assignee && <span>👤 {t.assignee}</span>}
                      <span className={late ? 'text-rose' : ''}>{t.due_date ? fmtDate(t.due_date) : 'sem prazo'}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-auto shrink-0">
                    <PriorityBadge p={t.priority} />
                    <Select value={t.status} onChange={(e) => quickStatus(t, e.target.value)} className="w-[120px] text-[11px] py-1">
                      <option value="todo">A fazer</option><option value="in_progress">Em progresso</option><option value="blocked">Bloqueado</option><option value="done">Concluído</option>
                    </Select>
                    <button onClick={() => setEdit(t)} className="text-ink-500 hover:text-acid cursor-pointer"><Pencil size={13} /></button>
                    <button onClick={() => setDel(t)} className="text-ink-500 hover:text-rose cursor-pointer"><Trash2 size={13} /></button>
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      )}

      {edit && <QuickTaskModal task={edit.id ? edit : null} projects={projects} defaultProjectId={edit.id ? undefined : edit.project_id}
        onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); bumpData() }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Apagar tarefa" width={400}>
        <p className="text-sm text-ink-300">Apagar <b>{del?.title}</b>?</p>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setDel(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={confirmDel}><Trash2 size={13} /> Apagar</Btn>
        </div>
      </Modal>
    </div>
  )
}

function QuickTaskModal({ task, projects, defaultProjectId, onClose, onSaved }: {
  task: Task | null; projects: Project[]; defaultProjectId?: number; onClose: () => void; onSaved: () => void
}) {
  const notify = useUI((s) => s.notify)
  const [f, setF] = useState({
    project_id: task?.project_id ?? defaultProjectId ?? projects[0]?.id ?? 0, title: task?.title ?? '', description: task?.description ?? '',
    status: task?.status ?? 'todo', priority: task?.priority ?? 'medium', assignee: task?.assignee ?? '',
    start_date: task?.start_date ?? '', due_date: task?.due_date ?? '', progress: task?.progress ?? 0,
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: k === 'progress' ? Number(e.target.value) : e.target.value })

  const submit = async () => {
    if (!f.title.trim()) { setError('O título é obrigatório.'); return }
    if (!f.project_id) { setError('Escolha um projeto.'); return }
    if (f.start_date && f.due_date && f.due_date < f.start_date) { setError('O prazo não pode ser anterior ao início.'); return }
    setBusy(true); setError(null)
    const payload = { ...f, title: f.title.trim(), start_date: f.start_date || null, due_date: f.due_date || null, project_id: Number(f.project_id) }
    try {
      if (task) await api.updateTask(task.id, payload)
      else await api.createTask(payload)
      notify(task ? 'Tarefa atualizada' : 'Tarefa criada', payload.title, 'success')
      onSaved()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Modal open onClose={onClose} title={task ? 'Editar tarefa' : 'Nova tarefa'} width={600}>
      <div className="space-y-3">
        <Field label="Projeto *">
          <Select value={f.project_id} onChange={set('project_id')}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Título *"><Input value={f.title} onChange={set('title')} autoFocus /></Field>
        <Field label="Descrição"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Field label="Estado"><Select value={f.status} onChange={set('status')}>
            <option value="todo">A fazer</option><option value="in_progress">Em progresso</option><option value="blocked">Bloqueado</option><option value="done">Concluído</option>
          </Select></Field>
          <Field label="Prioridade"><Select value={f.priority} onChange={set('priority')}>
            <option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="critical">Crítica</option>
          </Select></Field>
          <Field label="Responsável"><Input value={f.assignee} onChange={set('assignee')} /></Field>
          <Field label="Início"><Input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
          <Field label="Prazo"><Input type="date" value={f.due_date} onChange={set('due_date')} /></Field>
          <Field label={`Progresso: ${f.progress}%`}><input type="range" min={0} max={100} step={5} value={f.progress} onChange={set('progress')} className="w-full accent-[#d4ff3f]" /></Field>
        </div>
        {error && <div className="text-xs text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn variant="primary" onClick={submit} disabled={busy}>{busy ? 'A guardar…' : 'Guardar tarefa'}</Btn>
        </div>
      </div>
    </Modal>
  )
}
