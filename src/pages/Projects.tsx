import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Search, CalendarDays, AlertTriangle } from 'lucide-react'
import { api, fmtDate } from '../lib/api'
import type { Project } from '../lib/types'
import { useUI } from '../lib/store'
import { Badge, Btn, Empty, Field, Input, Modal, PageHeader, Panel, PriorityBadge, Progress, Select, StatusBadge, Textarea } from '../components/ui'

interface FormState {
  name: string; description: string; category: string; owners: string; status: string; priority: string
  start_date: string; due_date: string; budget: string
}
const emptyForm: FormState = { name: '', description: '', category: '', owners: '', status: 'planning', priority: 'medium', start_date: '', due_date: '', budget: '' }

export function ProjectFormModal({ open, onClose, initial, onSave }: {
  open: boolean; onClose: () => void; initial?: Partial<Project>; onSave: (data: Record<string, unknown>) => Promise<void>
}) {
  const [f, setF] = useState<FormState>(emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setError(null)
      setF(initial ? {
        name: initial.name || '', description: initial.description || '', category: initial.category || '',
        owners: (initial.owners || []).join(', '), status: initial.status || 'planning', priority: initial.priority || 'medium',
        start_date: initial.start_date || '', due_date: initial.due_date || '', budget: initial.budget != null ? String(initial.budget) : '',
      } : emptyForm)
    }
  }, [open, initial])

  const submit = async () => {
    if (!f.name.trim()) { setError('O nome é obrigatório.'); return }
    if (f.start_date && f.due_date && f.due_date < f.start_date) { setError('O prazo não pode ser anterior à data de início.'); return }
    if (f.budget !== '' && Number(f.budget) < 0) { setError('O orçamento não pode ser negativo.'); return }
    setBusy(true); setError(null)
    try {
      await onSave({
        name: f.name.trim(), description: f.description, category: f.category.trim(),
        owners: f.owners.split(',').map((s) => s.trim()).filter(Boolean),
        status: f.status, priority: f.priority, start_date: f.start_date || null, due_date: f.due_date || null,
        budget: f.budget === '' ? null : Number(f.budget),
      })
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy(false) }
  }

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <Modal open={open} onClose={onClose} title={initial?.id ? 'Editar projeto' : 'Novo projeto'}>
      <div className="space-y-3">
        <Field label="Nome *"><Input value={f.name} onChange={set('name')} placeholder="Ex.: Lançamento OmniView 2.0" autoFocus /></Field>
        <Field label="Descrição"><Textarea rows={3} value={f.description} onChange={set('description')} placeholder="Objetivo e âmbito do projeto" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria"><Input value={f.category} onChange={set('category')} placeholder="Produto, Marketing…" /></Field>
          <Field label="Responsáveis" hint="Separe por vírgulas"><Input value={f.owners} onChange={set('owners')} placeholder="Ana, Rui" /></Field>
          <Field label="Estado"><Select value={f.status} onChange={set('status')}>
            <option value="planning">Planeamento</option><option value="active">Ativo</option><option value="on_hold">Em pausa</option>
            <option value="completed">Concluído</option><option value="archived">Arquivado</option>
          </Select></Field>
          <Field label="Prioridade"><Select value={f.priority} onChange={set('priority')}>
            <option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="critical">Crítica</option>
          </Select></Field>
          <Field label="Data de início"><Input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
          <Field label="Prazo"><Input type="date" value={f.due_date} onChange={set('due_date')} /></Field>
          <Field label="Orçamento (opcional)"><Input type="number" min={0} step="100" value={f.budget} onChange={set('budget')} placeholder="0" /></Field>
        </div>
        {error && <div className="text-xs text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>Cancelar</Btn>
          <Btn variant="primary" onClick={submit} disabled={busy}>{busy ? 'A guardar…' : 'Guardar projeto'}</Btn>
        </div>
      </div>
    </Modal>
  )
}

export default function Projects() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const [list, setList] = useState<Project[] | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [open, setOpen] = useState(false)
  const [del, setDel] = useState<Project | null>(null)

  const load = () => api.projects().then(setList).catch((e) => notify('Erro a carregar projetos', e.message, 'error'))
  useEffect(() => { load() }, [])
  useEffect(() => { if (params.get('new')) { setOpen(true); params.delete('new'); setParams(params, { replace: true }) } }, [])

  const filtered = useMemo(() => (list || []).filter((p) =>
    (status === 'all' || p.status === status) && (priority === 'all' || p.priority === priority) &&
    (!q.trim() || p.name.toLowerCase().includes(q.toLowerCase()) || p.description.toLowerCase().includes(q.toLowerCase()) || p.category.toLowerCase().includes(q.toLowerCase()))
  ), [list, q, status, priority])

  const create = async (data: Record<string, unknown>) => {
    const p = await api.createProject(data)
    notify('Projeto criado', p.name, 'success')
    bumpData()
    nav(`/projects/${p.id}`)
  }

  const confirmDelete = async () => {
    if (!del) return
    try {
      await api.deleteProject(del.id)
      notify('Projeto apagado', del.name, 'info')
      setDel(null); bumpData(); load()
    } catch (e) { notify('Não foi possível apagar', (e as Error).message, 'error') }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Projects" subtitle="Gestão completa de projetos, tarefas, milestones e riscos.">
        <Btn variant="primary" onClick={() => setOpen(true)}><Plus size={13} /> Novo projeto</Btn>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar projetos…" className="pl-8 w-[220px]" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-[150px]">
          <option value="all">Todos os estados</option><option value="planning">Planeamento</option><option value="active">Ativo</option>
          <option value="on_hold">Em pausa</option><option value="completed">Concluído</option><option value="archived">Arquivado</option>
        </Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-[150px]">
          <option value="all">Todas as prioridades</option><option value="critical">Crítica</option><option value="high">Alta</option><option value="medium">Média</option><option value="low">Baixa</option>
        </Select>
        <span className="ml-auto font-mono text-[10px] text-ink-500">{filtered.length} projeto(s)</span>
      </div>

      {!list && <div className="text-xs text-ink-400">A carregar…</div>}
      {list && filtered.length === 0 && (
        <Panel><Empty title="Sem projetos" hint="Crie um projeto para começar a planear." icon={<CalendarDays size={26} />} /></Panel>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((p, i) => {
          const pct = p.task_total ? Math.round(((p.task_done || 0) / p.task_total) * 100) : 0
          return (
            <div key={p.id} className="brutal brutal-hover bg-ink-900 p-4 anim-in flex flex-col" style={{ animationDelay: `${i * 30}ms` }}>
              <div className="flex items-start justify-between gap-2 mb-2">
                <Link to={`/projects/${p.id}`} className="text-sm font-semibold text-ink-100 hover:text-acid transition-colors leading-snug">{p.name}</Link>
                <button onClick={() => setDel(p)} title="Apagar projeto" className="text-ink-600 hover:text-rose cursor-pointer shrink-0"><Trash2 size={14} /></button>
              </div>
              <p className="text-[11.5px] text-ink-400 line-clamp-2 min-h-[32px] mb-3">{p.description || 'Sem descrição.'}</p>
              <div className="flex items-center gap-1.5 flex-wrap mb-3">
                <StatusBadge s={p.status} />
                <PriorityBadge p={p.priority} />
                {p.category && <Badge color="#a8b2c4">{p.category}</Badge>}
              </div>
              <div className="mb-3">
                <div className="flex justify-between text-[10px] text-ink-500 mb-1">
                  <span>{p.task_done}/{p.task_total} tarefas</span><span className="font-mono">{pct}%</span>
                </div>
                <Progress value={pct} />
              </div>
              <div className="mt-auto flex items-center justify-between text-[10px] text-ink-500">
                <span className="flex items-center gap-1"><CalendarDays size={11} /> {fmtDate(p.start_date)} → {fmtDate(p.due_date)}</span>
                {(p.task_overdue || 0) > 0 && <span className="flex items-center gap-1 text-rose"><AlertTriangle size={11} /> {p.task_overdue} atrasada(s)</span>}
              </div>
              {p.owners.length > 0 && <div className="mt-2 text-[10px] text-ink-500 truncate">👤 {p.owners.join(', ')}</div>}
            </div>
          )
        })}
      </div>

      <ProjectFormModal open={open} onClose={() => setOpen(false)} onSave={create} />
      <Modal open={!!del} onClose={() => setDel(null)} title="Apagar projeto" width={420}>
        <p className="text-sm text-ink-300">Apagar <b>{del?.name}</b> remove todas as tarefas, milestones, riscos e canvas associados. Esta ação não pode ser anulada.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setDel(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={confirmDelete}><Trash2 size={13} /> Apagar definitivamente</Btn>
        </div>
      </Modal>
    </div>
  )
}
