import { useEffect, useState } from 'react'
import { Zap, Plus, Play, Pencil, Trash2, History, Clock, BellRing, ListChecks, Power, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import type { Automation, AutomationRun, Project } from '../lib/types'
import { useUI } from '../lib/store'
import { Btn, Empty, Field, Input, Modal, PageHeader, Panel, Select } from '../components/ui'

interface FormState {
  name: string
  trigger_type: 'condition' | 'schedule'
  condition: string
  days: number
  threshold: number
  every_minutes: number
  action_type: 'notify' | 'create_task'
  severity: string
  project_id: string
  task_title: string
  enabled: boolean
}

const emptyForm: FormState = {
  name: '', trigger_type: 'condition', condition: 'task_overdue', days: 3, threshold: 15, every_minutes: 1440,
  action_type: 'notify', severity: '', project_id: '', task_title: '', enabled: true,
}

const TRIGGER_DESC = (c: string) => ({
  task_overdue: 'Uma tarefa ultrapassa o prazo',
  task_due_soon: `Uma tarefa entra no prazo de ${'{days}'} dias`,
  project_stalled: `Um projeto fica sem atividade há ${'{days}'} dias`,
  milestone_due_soon: `Um milestone entra no prazo de ${'{days}'} dias`,
  risk_high: `Um risco aberto tem pontuação ≥ ${'{threshold}'}`,
}[c] || c)

function describe(a: Automation): string {
  const cfg = a.config || {}
  const acfg = a.action_config || {}
  let trig: string
  if (a.trigger_type === 'schedule') trig = `A cada ${Number(cfg.every_minutes || 60)} minuto(s)`
  else trig = TRIGGER_DESC(String(cfg.condition || '')).replace('{days}', String(cfg.days ?? 14)).replace('{threshold}', String(cfg.threshold ?? 15))
  const action = a.action_type === 'create_task'
    ? `Criar tarefa${acfg.title ? ` “${acfg.title}”` : ''} no projeto #${acfg.project_id ?? '?'}`
    : `Criar notificação${acfg.severity ? ` (${acfg.severity})` : ''} · ${acfg.template === 'daily_summary' ? 'resumo diário' : 'recomendação'}`
  return `${trig} → ${action}`
}

export default function Automations() {
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const dataRev = useUI((s) => s.dataRev)
  const [list, setList] = useState<Automation[] | null>(null)
  const [meta, setMeta] = useState<{ conditions: Record<string, string>; actions: Record<string, string> } | null>(null)
  const [runs, setRuns] = useState<AutomationRun[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [modal, setModal] = useState<{ open: boolean; editing: Automation | null }>({ open: false, editing: null })
  const [form, setForm] = useState<FormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [historyFor, setHistoryFor] = useState<number | null>(null)
  const [historyRuns, setHistoryRuns] = useState<AutomationRun[]>([])
  const [runningId, setRunningId] = useState<number | null>(null)

  const load = () => {
    api.automations().then(setList).catch((e) => notify('Erro', e.message, 'error'))
    api.allAutomationRuns().then(setRuns).catch(() => { })
  }
  useEffect(() => { api.automationsMeta().then(setMeta).catch(() => { }); api.projects().then(setProjects).catch(() => { }) }, [])
  useEffect(() => { load() }, [dataRev])

  const openCreate = () => { setForm(emptyForm); setError(null); setModal({ open: true, editing: null }) }
  const openEdit = (a: Automation) => {
    const cfg = a.config || {}
    const acfg = a.action_config || {}
    setForm({
      name: a.name, trigger_type: a.trigger_type, condition: String(cfg.condition || 'task_overdue'),
      days: Number(cfg.days ?? 3), threshold: Number(cfg.threshold ?? 15), every_minutes: Number(cfg.every_minutes ?? 60),
      action_type: a.action_type, severity: String(acfg.severity || ''), project_id: acfg.project_id ? String(acfg.project_id) : '',
      task_title: String(acfg.title || ''), enabled: a.enabled,
    })
    setError(null)
    setModal({ open: true, editing: a })
  }

  const save = async () => {
    if (!form.name.trim()) { setError('O nome é obrigatório.'); return }
    if ((form.trigger_type === 'condition' && ['task_due_soon', 'project_stalled', 'milestone_due_soon'].includes(form.condition) && form.days < 1) ||
      (form.trigger_type === 'schedule' && form.every_minutes < 1)) { setError('Indique um número de dias/minutos válido (≥ 1).'); return }
    if (form.action_type === 'create_task' && !form.project_id) { setError('Escolha o projeto onde a tarefa será criada.'); return }
    const config: Record<string, unknown> = form.trigger_type === 'schedule'
      ? { every_minutes: Number(form.every_minutes) }
      : { condition: form.condition, days: Number(form.days), threshold: Number(form.threshold) }
    const action_config: Record<string, unknown> = form.action_type === 'create_task'
      ? { project_id: Number(form.project_id), title: form.task_title.trim() || `[Automação] ${form.name.trim()}` }
      : { severity: form.severity || undefined, template: form.trigger_type === 'schedule' ? 'daily_summary' : (form.condition === 'task_overdue' ? 'task_overdue' : form.condition === 'project_stalled' ? 'project_stalled' : 'generic') }
    setBusy(true); setError(null)
    try {
      const payload = { name: form.name.trim(), trigger_type: form.trigger_type, config, action_type: form.action_type, action_config, enabled: form.enabled }
      if (modal.editing) await api.updateAutomation(modal.editing.id, payload)
      else await api.createAutomation(payload)
      notify(modal.editing ? 'Automação atualizada' : 'Automação criada', form.name, 'success')
      setModal({ open: false, editing: null }); load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const toggle = async (a: Automation) => {
    try { await api.updateAutomation(a.id, { enabled: !a.enabled }); load() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const runNow = async (a: Automation) => {
    setRunningId(a.id)
    try {
      const r = await api.runAutomation(a.id)
      notify(r.status === 'error' ? 'Erro na automação' : r.created ? 'Automação executada' : 'Automação verificada', r.message, r.status === 'error' ? 'error' : r.created ? 'success' : 'info')
      bumpData()
      load()
    } catch (e) { notify('Erro', (e as Error).message, 'error') } finally { setRunningId(null) }
  }

  const remove = async (a: Automation) => {
    if (!confirm(`Apagar a automação “${a.name}”? O histórico de execuções também será removido.`)) return
    try { await api.deleteAutomation(a.id); notify('Automação apagada', a.name, 'info'); load(); bumpData() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const toggleHistory = async (a: Automation) => {
    if (historyFor === a.id) { setHistoryFor(null); return }
    setHistoryFor(a.id)
    try { setHistoryRuns(await api.automationRuns(a.id)) } catch { setHistoryRuns([]) }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Automations" subtitle="Condições, agendamentos e ações automáticas. Cada execução fica registada no histórico.">
        <Btn onClick={load}><RefreshCw size={13} /> Atualizar</Btn>
        <Btn variant="primary" onClick={openCreate}><Plus size={13} /> Nova automação</Btn>
      </PageHeader>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-3">
        <div className="space-y-2.5">
          {!list && <div className="text-xs text-ink-400">A carregar…</div>}
          {list && list.length === 0 && <Panel><Empty title="Sem automações" hint="Crie uma automação para receber notificações quando algo importante acontece." icon={<Zap size={26} />} /></Panel>}
          {list?.map((a) => (
            <div key={a.id} className={`brutal bg-ink-900 p-4 anim-in ${a.enabled ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <div className={`w-8 h-8 shrink-0 flex items-center justify-center border ${a.enabled ? 'border-acid/40 bg-acid/10 text-acid' : 'border-ink-600 text-ink-500'}`}>
                  {a.action_type === 'create_task' ? <ListChecks size={15} /> : <BellRing size={15} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold">{a.name}</span>
                    <span className={`font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 border ${a.enabled ? 'text-acid border-acid/40' : 'text-ink-500 border-ink-600'}`}>{a.enabled ? 'Ativa' : 'Desativada'}</span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-ink-500">{a.trigger_type === 'schedule' ? 'Agendamento' : 'Condição'}</span>
                  </div>
                  <div className="text-[12px] text-ink-300 mt-1">{describe(a)}</div>
                  <div className="text-[11px] text-ink-500 mt-2 flex items-center gap-1.5 flex-wrap">
                    <Clock size={11} />
                    {a.last_run ? (
                      <>
                        <span>Última execução: {new Date(a.last_run.created_at).toLocaleString('pt-PT')}</span>
                        <span className={`px-1 border ${a.last_run.status === 'ok' ? 'text-acid border-acid/40' : a.last_run.status === 'error' ? 'text-rose border-rose/40' : 'text-ink-400 border-ink-600'}`}>{a.last_run.status}</span>
                        <span className="text-ink-400">{a.last_run.message}</span>
                      </>
                    ) : <span>Ainda não executada</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button title={a.enabled ? 'Desativar' : 'Ativar'} onClick={() => toggle(a)}
                    className={`p-1.5 border cursor-pointer ${a.enabled ? 'border-acid/40 text-acid hover:bg-acid/10' : 'border-ink-600 text-ink-400 hover:border-ink-500'}`}><Power size={13} /></button>
                  <Btn onClick={() => runNow(a)} disabled={runningId === a.id} title="Executar agora"><Play size={12} /> {runningId === a.id ? '…' : 'Executar'}</Btn>
                  <button title="Histórico" onClick={() => toggleHistory(a)} className={`p-1.5 border cursor-pointer ${historyFor === a.id ? 'border-acid text-acid' : 'border-ink-600 text-ink-400 hover:border-ink-500'}`}><History size={13} /></button>
                  <button title="Editar" onClick={() => openEdit(a)} className="p-1.5 border border-ink-600 text-ink-400 hover:text-acid hover:border-ink-500 cursor-pointer"><Pencil size={13} /></button>
                  <button title="Apagar" onClick={() => remove(a)} className="p-1.5 border border-ink-600 text-ink-400 hover:text-rose hover:border-rose/50 cursor-pointer"><Trash2 size={13} /></button>
                </div>
              </div>
              {historyFor === a.id && (
                <div className="mt-3 border-t border-ink-700 pt-2 space-y-1 anim-in">
                  <div className="mono-label mb-1">Histórico de execuções</div>
                  {historyRuns.length === 0 && <div className="text-[11px] text-ink-500">Sem execuções registadas.</div>}
                  {historyRuns.map((r) => (
                    <div key={r.id} className="flex items-start gap-2 text-[11px] bg-ink-850 border border-ink-700 px-2 py-1.5">
                      <span className={`font-mono text-[9px] uppercase px-1 shrink-0 ${r.status === 'ok' ? 'text-acid' : r.status === 'error' ? 'text-rose' : 'text-amber'}`}>{r.status}</span>
                      <span className="text-ink-300 flex-1">{r.message}</span>
                      <span className="font-mono text-[9px] text-ink-500 shrink-0">{new Date(r.created_at).toLocaleString('pt-PT')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <Panel title="Como funciona">
            <div className="p-3 text-[11.5px] text-ink-400 space-y-2 leading-relaxed">
              <p><b className="text-ink-200">Condições</b> são avaliadas periodicamente (a cada 60 s) e quando os dados mudam. Uma notificação não lida com o mesmo título não é repetida.</p>
              <p><b className="text-ink-200">Agendamentos</b> executam conforme o intervalo configurado (mínimo recomendado: 60 min). O resumo diário agrega projetos, tarefas abertas e atrasos.</p>
              <p><b className="text-ink-200">Notificações</b> aparecem no sino da topbar com severidade e recomendações. “Executar agora” força uma execução imediata.</p>
              <p className="text-ink-500">As regras baseiam-se nos dados reais da base SQLite. Nada é inventado.</p>
            </div>
          </Panel>
          <Panel title="Execuções recentes (todas)">
            <div className="p-2 max-h-[320px] overflow-y-auto space-y-1">
              {runs.length === 0 && <div className="text-[11px] text-ink-500 p-2">Sem execuções.</div>}
              {runs.slice(0, 25).map((r) => (
                <div key={r.id} className="text-[11px] px-2 py-1.5 bg-ink-850 border border-ink-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-200 truncate">{r.automation_name || `#${r.automation_id}`}</span>
                    <span className={`font-mono text-[9px] uppercase ${r.status === 'ok' ? 'text-acid' : r.status === 'error' ? 'text-rose' : 'text-amber'}`}>{r.status}</span>
                  </div>
                  <div className="text-ink-400 mt-0.5">{r.message}</div>
                  <div className="font-mono text-[9px] text-ink-600 mt-0.5">{new Date(r.created_at).toLocaleString('pt-PT')}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <Modal open={modal.open} onClose={() => setModal({ open: false, editing: null })} title={modal.editing ? 'Editar automação' : 'Nova automação'} width={620}>
        <div className="space-y-3">
          <Field label="Nome *"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Alertar tarefas em atraso" autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo de gatilho">
              <Select value={form.trigger_type} onChange={(e) => setForm({ ...form, trigger_type: e.target.value as FormState['trigger_type'] })}>
                <option value="condition">Condição (avaliada continuamente)</option>
                <option value="schedule">Agendamento (por intervalo)</option>
              </Select>
            </Field>
            {form.trigger_type === 'condition' ? (
              <Field label="Condição">
                <Select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
                  {Object.entries(meta?.conditions || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
            ) : (
              <Field label="Intervalo (minutos)" hint="1440 = uma vez por dia">
                <Input type="number" min={60} value={form.every_minutes} onChange={(e) => setForm({ ...form, every_minutes: Number(e.target.value) })} />
              </Field>
            )}
          </div>
          {form.trigger_type === 'condition' && ['task_due_soon', 'project_stalled', 'milestone_due_soon'].includes(form.condition) && (
            <Field label="Dias (N)"><Input type="number" min={1} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} /></Field>
          )}
          {form.trigger_type === 'condition' && form.condition === 'risk_high' && (
            <Field label="Pontuação mínima (probabilidade × impacto, 1–25)"><Input type="number" min={1} max={25} value={form.threshold} onChange={(e) => setForm({ ...form, threshold: Number(e.target.value) })} /></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ação">
              <Select value={form.action_type} onChange={(e) => setForm({ ...form, action_type: e.target.value as FormState['action_type'] })}>
                <option value="notify">Criar notificação com recomendação</option>
                <option value="create_task">Criar tarefa</option>
              </Select>
            </Field>
            {form.action_type === 'notify' ? (
              <Field label="Severidade" hint="Vazio = severidade do alerta">
                <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                  <option value="">Automática</option><option value="info">Info</option><option value="warning">Alerta</option>
                  <option value="critical">Crítico</option><option value="opportunity">Oportunidade</option>
                </Select>
              </Field>
            ) : (
              <>
                <Field label="Projeto *">
                  <Select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                    <option value="">Escolher…</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </Field>
              </>
            )}
          </div>
          {form.action_type === 'create_task' && (
            <Field label="Título da tarefa" hint="Vazio = “[Automação] nome”">
              <Input value={form.task_title} onChange={(e) => setForm({ ...form, task_title: e.target.value })} placeholder="[Automação] Rever prazos" />
            </Field>
          )}
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="accent-[#d4ff3f]" /> Ativa
          </label>
          {error && <div className="text-xs text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
          <div className="flex justify-end gap-2 pt-1">
            <Btn variant="ghost" onClick={() => setModal({ open: false, editing: null })}>Cancelar</Btn>
            <Btn variant="primary" onClick={save} disabled={busy}>{busy ? 'A guardar…' : 'Guardar automação'}</Btn>
          </div>
        </div>
      </Modal>
    </div>
  )
}
