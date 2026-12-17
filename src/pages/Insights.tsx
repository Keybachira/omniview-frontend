import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, ShieldAlert, TriangleAlert, Lightbulb, Info, Clock, ChevronDown, ChevronUp, Sparkles, History } from 'lucide-react'
import { api } from '../lib/api'
import type { Insight, InsightResult } from '../lib/types'
import { useUI } from '../lib/store'
import { Empty, PageHeader, Panel } from '../components/ui'

const SEV: Record<string, { label: string; color: string; icon: typeof Info }> = {
  critical: { label: 'Crítico', color: '#fb7185', icon: ShieldAlert },
  warning: { label: 'Alerta', color: '#fbbf24', icon: TriangleAlert },
  opportunity: { label: 'Oportunidade', color: '#d4ff3f', icon: Lightbulb },
  info: { label: 'Info', color: '#4cc9f0', icon: Info },
}
const KIND: Record<string, { label: string; color: string; hint: string }> = {
  fact: { label: 'Facto', color: '#a8b2c4', hint: 'Medido diretamente nos dados' },
  estimate: { label: 'Estimativa', color: '#4cc9f0', hint: 'Calculado por regra simples' },
  forecast: { label: 'Previsão', color: '#fbbf24', hint: 'Projeção sobre o futuro' },
}
const CAT: Record<string, string> = {
  deadline: 'Prazos', blocker: 'Bloqueios', dependency: 'Dependências', inconsistency: 'Inconsistências', milestone: 'Milestones',
  project: 'Projetos', progress: 'Progresso', forecast: 'Previsão', planning: 'Planeamento', activity: 'Atividade', risk: 'Riscos', workload: 'Carga',
}

function Card({ f, projectName }: { f: Insight; projectName?: string }) {
  const [open, setOpen] = useState(false)
  const sev = SEV[f.severity] || SEV.info
  const kind = KIND[f.kind] || KIND.fact
  const Icon = sev.icon
  return (
    <div className="bg-ink-900 border border-ink-700 brutal-hover anim-in">
      <div className="flex gap-3 p-3.5">
        <div className="w-8 h-8 shrink-0 flex items-center justify-center border" style={{ borderColor: `${sev.color}55`, background: `${sev.color}14` }}>
          <Icon size={15} style={{ color: sev.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5" style={{ color: sev.color, border: `1px solid ${sev.color}55` }}>{sev.label}</span>
            <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5" title={kind.hint} style={{ color: kind.color, border: `1px solid ${kind.color}55` }}>{kind.label}</span>
            <span className="font-mono text-[9px] text-ink-500 uppercase">{CAT[f.category] || f.category}</span>
            {f.project_id && <Link to={`/projects/${f.project_id}`} className="text-[10px] text-cyan hover:underline ml-auto">↗ {projectName || `Projeto #${f.project_id}`}</Link>}
          </div>
          <div className="text-[13px] font-medium text-ink-100">{f.title}</div>
          <div className="text-[12px] text-ink-300 mt-1 leading-relaxed">{f.detail}</div>
          <button onClick={() => setOpen(!open)} className="flex items-center gap-1 text-[10px] text-ink-500 hover:text-acid mt-2 cursor-pointer font-mono uppercase tracking-wider">
            {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />} Porque foi apresentado?
          </button>
          {open && (
            <div className="mt-2 bg-ink-950 border border-ink-700 p-2.5 space-y-2 anim-in">
              <div className="text-[11px]"><span className="mono-label">Regra</span><div className="text-ink-300 mt-0.5">{f.reason}</div></div>
              <div className="text-[11px]"><span className="mono-label">Evidência (dados usados)</span>
                <pre className="text-[10px] text-ink-400 mt-1 overflow-x-auto font-mono whitespace-pre-wrap">{JSON.stringify(f.evidence, null, 2)}</pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Insights() {
  const notify = useUI((s) => s.notify)
  const dataRev = useUI((s) => s.dataRev)
  const [res, setRes] = useState<InsightResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [sev, setSev] = useState<string>('all')
  const [events, setEvents] = useState<{ id: number; type: string; message: string; created_at: string }[]>([])

  const load = async (force: boolean) => {
    setLoading(true)
    try {
      const r = await api.insights(force)
      setRes(r)
      if (force) notify('Análise concluída', `${r.summary.counts.critical || 0} crítico(s), ${r.summary.counts.warning || 0} alerta(s)`, 'success')
    } catch (e) { notify('Erro na análise', (e as Error).message, 'error') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(false); api.events(40).then(setEvents).catch(() => {}) }, [dataRev])

  const findings = (res?.findings || []).filter((f) => sev === 'all' || f.severity === sev)
  const counts = res?.summary.counts
  const kinds = res?.summary.kinds

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="AI Insights" subtitle="Motor de monitorização determinístico: cada conclusão mostra a regra e os dados que a originaram.">
        <button onClick={() => load(true)} disabled={loading}
          className="flex items-center gap-1.5 text-[11px] bg-acid text-ink-950 px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-50">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> {loading ? 'A analisar…' : 'Reanalisar'}
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        {(['critical', 'warning', 'opportunity', 'info'] as const).map((k) => {
          const s = SEV[k]
          return (
            <button key={k} onClick={() => setSev(sev === k ? 'all' : k)}
              className={`brutal bg-ink-900 p-3.5 text-left cursor-pointer transition-colors ${sev === k ? 'border-acid' : ''}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="mono-label">{s.label}</span>
                <s.icon size={14} style={{ color: s.color }} />
              </div>
              <div className="text-2xl font-semibold" style={{ color: s.color }}>{counts?.[k] ?? 0}</div>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4 text-[11px] text-ink-400">
        <span className="flex items-center gap-1"><Sparkles size={12} className="text-acid" /> Dados: {res?.summary.active_projects} projeto(s) ativo(s), {res?.summary.open_tasks} tarefa(s) aberta(s), {res?.summary.overdue_tasks} atrasada(s)</span>
        <span className="font-mono text-[10px]">FACTOS {kinds?.fact ?? 0} · ESTIMATIVAS {kinds?.estimate ?? 0} · PREVISÕES {kinds?.forecast ?? 0}</span>
        <span className="font-mono text-[10px] ml-auto">{res?.cached ? 'em cache' : 'calculado agora'} · {res?.generated_at ? new Date(res.generated_at).toLocaleTimeString('pt-PT') : ''}</span>
        {sev !== 'all' && <button onClick={() => setSev('all')} className="text-acid hover:underline cursor-pointer">limpar filtro</button>}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-3">
        <div className="space-y-2">
          {!res && <div className="text-xs text-ink-400">A analisar dados…</div>}
          {res && findings.length === 0 && (
            <Panel><Empty title="Nenhum problema detetado" hint="Com os dados atuais não existem atrasos, bloqueios nem inconsistências. Crie tarefas com prazos para ativar mais regras." icon={<Lightbulb size={26} />} /></Panel>
          )}
          {findings.map((f) => <Card key={f.id} f={f} />)}
        </div>

        <div className="space-y-3">
          <Panel title="Resumo da evolução">
            <div className="p-3 space-y-2 text-[12px] text-ink-300">
              <div className="flex justify-between"><span>Projetos</span><span className="font-mono text-ink-100">{res?.summary.projects}</span></div>
              <div className="flex justify-between"><span>Projetos ativos</span><span className="font-mono text-ink-100">{res?.summary.active_projects}</span></div>
              <div className="flex justify-between"><span>Tarefas concluídas</span><span className="font-mono text-acid">{res?.summary.done_tasks}</span></div>
              <div className="flex justify-between"><span>Tarefas abertas</span><span className="font-mono text-cyan">{res?.summary.open_tasks}</span></div>
              <div className="flex justify-between"><span>Tarefas atrasadas</span><span className="font-mono text-rose">{res?.summary.overdue_tasks}</span></div>
              <p className="text-[10.5px] text-ink-500 pt-1 border-t border-ink-700">
                Factos vêm de campos da base de dados. Estimativas e previsões são calculadas por regras explícitas (ver “Porque foi apresentado?”).
              </p>
            </div>
          </Panel>
          <Panel title="Histórico de decisões e eventos">
            <div className="p-2 max-h-[360px] overflow-y-auto space-y-1">
              {events.length === 0 && <div className="text-[11px] text-ink-500 p-2">Sem eventos.</div>}
              {events.map((e) => (
                <div key={e.id} className="flex gap-2 text-[11px] px-1.5 py-1">
                  <History size={11} className="text-ink-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-ink-300 truncate">{e.message || e.type}</div>
                    <div className="font-mono text-[9px] text-ink-500 flex items-center gap-1"><Clock size={9} /> {new Date(e.created_at).toLocaleString('pt-PT')} · {e.type}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
