import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, AlertTriangle, CheckCircle2, Clock, FolderKanban, ListTodo, ArrowUpRight, Sparkles } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, fmtDate } from '../lib/api'
import type { InsightResult, OverviewData } from '../lib/types'
import { Badge, Empty, PageHeader, Panel, Progress, STATUS_COLOR, STATUS_LABEL } from '../components/ui'

const PIE_COLORS = ['#7b869a', '#4cc9f0', '#fb7185', '#d4ff3f', '#fbbf24']

export const tooltipStyle = {
  contentStyle: { background: '#11141a', border: '1px solid #2c3340', borderRadius: 0, fontSize: 11, color: '#e6ebf2' },
  labelStyle: { color: '#a8b2c4', fontSize: 10 },
  itemStyle: { color: '#e6ebf2' },
  cursor: { fill: 'rgba(76,201,240,0.08)', stroke: '#2c3340' },
}

export default function Overview() {
  const nav = useNavigate()
  const [data, setData] = useState<OverviewData | null>(null)
  const [ins, setIns] = useState<InsightResult | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    api.overview().then(setData).catch((e) => setErr(e.message))
    api.insights().then(setIns).catch(() => {})
  }, [])

  if (err) return <div className="p-6 text-sm text-rose">Erro ao carregar: {err}</div>
  if (!data) return <div className="p-6 text-xs text-ink-400">A carregar…</div>
  const k = data.kpi
  const kpis = [
    { label: 'Projetos ativos', value: k.active_projects, sub: `${k.projects} no total`, icon: FolderKanban, color: '#4cc9f0' },
    { label: 'Tarefas abertas', value: k.open_tasks, sub: `${k.done_tasks} concluídas`, icon: ListTodo, color: '#d4ff3f' },
    { label: 'Taxa de conclusão', value: `${k.completion_rate}%`, sub: 'tarefas concluídas', icon: CheckCircle2, color: '#d4ff3f' },
    { label: 'Tarefas atrasadas', value: k.overdue_tasks, sub: `${k.due_this_week} vencem em 7 dias`, icon: AlertTriangle, color: k.overdue_tasks ? '#fb7185' : '#7b869a' },
  ]

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Overview" subtitle="Centro de comando — dados reais da tua base de dados local.">
        <button onClick={() => nav('/canvas')} className="text-[11px] flex items-center gap-1 border border-ink-600 px-2.5 py-1.5 hover:border-acid hover:text-acid cursor-pointer">
          Abrir canvas <ArrowUpRight size={12} />
        </button>
        <button onClick={() => nav('/projects?new=1')} className="text-[11px] bg-acid text-ink-950 px-2.5 py-1.5 font-semibold cursor-pointer">Novo projeto</button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {kpis.map((c, i) => (
          <div key={c.label} className="brutal bg-ink-900 p-4 anim-in" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-center justify-between mb-3">
              <span className="mono-label">{c.label}</span>
              <c.icon size={15} style={{ color: c.color }} />
            </div>
            <div className="text-2xl font-semibold tracking-tight" style={{ color: c.color }}>{c.value}</div>
            <div className="text-[11px] text-ink-500 mt-1">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-4">
        <Panel title="Evolução semanal · tarefas concluídas" className="xl:col-span-2">
          <div className="h-[220px] p-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.weekly_completed}>
                <defs>
                  <linearGradient id="acidGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d4ff3f" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#d4ff3f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1f242e" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} width={24} />
                <Tooltip {...tooltipStyle} />
                <Area type="monotone" dataKey="value" name="Concluídas" stroke="#d4ff3f" strokeWidth={2} fill="url(#acidGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Tarefas por estado">
          <div className="h-[220px] flex items-center">
            {data.charts.task_status.length === 0 ? <div className="w-full"><Empty title="Sem tarefas" /></div> : (
              <>
                <ResponsiveContainer width="55%" height="100%">
                  <PieChart>
                    <Pie data={data.charts.task_status} dataKey="value" nameKey="name" innerRadius={40} outerRadius={68} paddingAngle={2} stroke="none">
                      {data.charts.task_status.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip {...tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-2 pr-3">
                  {data.charts.task_status.map((s, i) => (
                    <div key={s.name} className="flex items-center gap-2 text-[11px]">
                      <span className="w-2 h-2" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                      <span className="text-ink-300">{STATUS_LABEL[s.name] || s.name}</span>
                      <span className="ml-auto font-mono text-ink-400">{s.value}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <Panel title="Progresso por projeto" className="xl:col-span-1">
          <div className="p-4 space-y-3.5">
            {data.projects.length === 0 && <Empty title="Sem projetos" hint="Crie o primeiro projeto para ver o progresso." />}
            {data.projects.map((p) => {
              const pct = p.total ? Math.round((p.done / p.total) * 100) : 0
              return (
                <Link key={p.id} to={`/projects/${p.id}`} className="block group">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-ink-200 group-hover:text-acid transition-colors truncate">{p.name}</span>
                    <span className="font-mono text-[10px] text-ink-400">{p.done}/{p.total} · {pct}%</span>
                  </div>
                  <Progress value={pct} color={STATUS_COLOR[p.status] || '#d4ff3f'} />
                  <div className="flex items-center gap-2 mt-1.5">
                    <Badge color={STATUS_COLOR[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                    <span className="text-[10px] text-ink-500">prazo {fmtDate(p.due_date)}</span>
                  </div>
                </Link>
              )
            })}
          </div>
        </Panel>

        <Panel title="Tarefas por prioridade (abertas)" className="xl:col-span-1">
          <div className="h-[240px] p-3">
            {data.charts.task_priority.length === 0 ? <Empty title="Sem tarefas abertas" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.task_priority}>
                  <CartesianGrid stroke="#1f242e" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} width={24} />
                  <Tooltip {...tooltipStyle} />
                  <Bar dataKey="value" name="Tarefas" fill="#4cc9f0" barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel title="AI Insights · principais sinais" className="xl:col-span-1"
          action={<Link to="/insights" className="text-[10px] text-acid hover:underline">Ver todos</Link>}>
          <div className="p-3 space-y-2 max-h-[240px] overflow-y-auto">
            {!ins && <div className="text-xs text-ink-500 p-2">A analisar…</div>}
            {ins && ins.findings.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-ink-300 p-2"><CheckCircle2 size={14} className="text-acid" /> Nenhum problema detetado.</div>
            )}
            {ins?.findings.slice(0, 6).map((f) => (
              <div key={f.id} className="flex gap-2 p-2 bg-ink-850 border border-ink-700">
                <span className={`w-1 shrink-0 ${f.severity === 'critical' ? 'bg-rose' : f.severity === 'warning' ? 'bg-amber' : f.severity === 'opportunity' ? 'bg-acid' : 'bg-cyan'}`} />
                <div className="min-w-0">
                  <div className="text-[11px] text-ink-200 leading-snug">{f.title}</div>
                  <div className="text-[10px] text-ink-500 mt-0.5 font-mono">{f.kind === 'fact' ? 'FACTO' : f.kind === 'estimate' ? 'ESTIMATIVA' : 'PREVISÃO'}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-ink-500">
        <Activity size={12} /> <Sparkles size={12} className="text-acid" /> Dados calculados em tempo real a partir do SQLite local. <Clock size={12} /> {new Date().toLocaleTimeString('pt-PT')}
      </div>
    </div>
  )
}
