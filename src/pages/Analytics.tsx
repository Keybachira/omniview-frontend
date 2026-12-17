import { useEffect, useRef, useState } from 'react'
import { BarChart3, RefreshCw, FileDown } from 'lucide-react'
import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, PolarAngleAxis, PolarGrid,
  PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from '../lib/api'
import type { ChartData, OverviewData, Project } from '../lib/types'
import { useUI } from '../lib/store'
import { Empty, PageHeader, Panel, Select } from '../components/ui'
import { tooltipStyle } from './Overview'

const METRICS: { metric: string; label: string }[] = [
  { metric: 'weekly_completed', label: 'Tarefas concluídas por semana' },
  { metric: 'cumulative_completed', label: 'Tarefas concluídas (acumulado)' },
  { metric: 'task_status', label: 'Tarefas por estado' },
  { metric: 'task_priority', label: 'Distribuição de prioridades (abertas)' },
  { metric: 'project_progress', label: 'Progresso por projeto (%)' },
  { metric: 'tasks_by_project', label: 'Tarefas por projeto (concluídas vs abertas)' },
  { metric: 'project_status', label: 'Projetos por estado' },
  { metric: 'workload', label: 'Tarefas abertas por responsável' },
  { metric: 'project_health', label: 'Progresso real vs planeado (%)' },
]
const COLORS = ['#d4ff3f', '#4cc9f0', '#fb7185', '#fbbf24', '#a78bfa', '#7b869a', '#34d399']

function MetricChart({ data, type }: { data: ChartData | null; type: string }) {
  if (!data) return <div className="text-xs text-ink-500 p-3">A carregar…</div>
  const series = data.series as Record<string, string | number>[]
  if (series.length === 0) return <Empty title="Sem dados para esta métrica" hint="Adicione projetos e tarefas para gerar o gráfico." />
  const keys = Object.keys(series[0]).filter((k) => k !== 'name')
  const isPie = type === 'pie' && keys.length === 1
  const firstKey = keys[0]

  if (isPie) {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={series} dataKey={firstKey} nameKey="name" innerRadius="40%" outerRadius="72%" paddingAngle={2} stroke="none">
            {series.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    )
  }
  if (type === 'line' || type === 'area') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        {type === 'line' ? (
          <LineChart data={series} margin={{ top: 8, right: 12, left: -12 }}>
            <CartesianGrid stroke="#1f242e" vertical={false} />
            <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />
            {keys.map((k, i) => <Line key={k} type="monotone" dataKey={k} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={{ r: 2 }} />)}
          </LineChart>
        ) : (
          <AreaChart data={series} margin={{ top: 8, right: 12, left: -12 }}>
            <CartesianGrid stroke="#1f242e" vertical={false} />
            <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />
            {keys.map((k, i) => <Area key={k} type="monotone" dataKey={k} stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.18} strokeWidth={2} />)}
          </AreaChart>
        )}
      </ResponsiveContainer>
    )
  }
  if (type === 'radar') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={series}>
          <PolarGrid stroke="#1f242e" />
          <PolarAngleAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} />
          <PolarRadiusAxis tick={{ fill: '#4a5364', fontSize: 9 }} axisLine={false} />
          <Tooltip {...tooltipStyle} />
          {keys.map((k, i) => (
            <Radar key={k} dataKey={k} stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.25} />
          ))}
        </RadarChart>
      </ResponsiveContainer>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={series} margin={{ top: 8, right: 12, left: -12 }}>
        <CartesianGrid stroke="#1f242e" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip {...tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />
        {keys.map((k, i) => <Bar key={k} dataKey={k} fill={COLORS[i % COLORS.length]} barSize={keys.length > 1 ? 14 : 26} stackId={keys.length > 1 ? 's' : undefined} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function Analytics() {
  const notify = useUI((s) => s.notify)
  const [ov, setOv] = useState<OverviewData | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState('')
  const [metric, setMetric] = useState('weekly_completed')
  const [type, setType] = useState('bar')
  const [custom, setCustom] = useState<ChartData | null>(null)
  const [tick, setTick] = useState(0)
  const [exporting, setExporting] = useState(false)
  const reportRef = useRef<HTMLDivElement>(null)

  useEffect(() => { api.projects().then(setProjects).catch(() => { }) }, [tick])
  useEffect(() => { api.overview().then(setOv).catch(() => { }) }, [tick])
  useEffect(() => {
    setCustom(null)
    api.chart(metric, projectId ? Number(projectId) : null).then(setCustom).catch(() => { })
  }, [metric, projectId, tick])

  const exportReport = async () => {
    if (!reportRef.current) return
    setExporting(true)
    try {
      const png = await toPng(reportRef.current, { backgroundColor: '#0b0d11', pixelRatio: 2 })
      const img = new Image()
      img.src = png
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej })
      const landscape = img.width >= img.height
      const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
      const pw = pdf.internal.pageSize.getWidth()
      const ph = pdf.internal.pageSize.getHeight()
      const margin = 24
      const w = pw - margin * 2
      const top = margin + 10
      const h = Math.min(ph - top - margin, (img.height / img.width) * w)
      pdf.setFontSize(9)
      pdf.text(`OMNIVIEW — Relatório de Analytics · ${new Date().toLocaleDateString('pt-PT')}`, margin, margin + 2)
      pdf.addImage(png, 'PNG', margin, top, w, h)
      pdf.save(`omniview-relatorio-${new Date().toISOString().slice(0, 10)}.pdf`)
      notify('Relatório exportado', 'PDF com os gráficos atuais guardado no computador.', 'success')
    } catch (e) { notify('Erro ao exportar', (e as Error).message, 'error') } finally { setExporting(false) }
  }

  const kpi = ov?.kpi

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Analytics" subtitle="Visualizações interativas alimentadas diretamente pela base de dados. Filtre por projeto e exporte relatórios.">
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-[190px]" title="Filtrar explorador por projeto">
          <option value="">Todos os projetos</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <button onClick={() => setTick((t) => t + 1)} className="flex items-center gap-1.5 text-[11px] border border-ink-600 px-2.5 py-1.5 hover:border-acid hover:text-acid cursor-pointer">
          <RefreshCw size={12} /> Atualizar
        </button>
        <button onClick={exportReport} disabled={exporting} className="flex items-center gap-1.5 text-[11px] bg-acid text-ink-950 font-semibold px-2.5 py-1.5 cursor-pointer disabled:opacity-50">
          <FileDown size={12} /> {exporting ? 'A exportar…' : 'Exportar relatório PDF'}
        </button>
      </PageHeader>

      {!ov && <div className="text-xs text-ink-400">A carregar…</div>}

      <div ref={reportRef} className="bg-ink-950/40">
        {ov && kpi && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
            {[
              { label: 'Taxa de conclusão', value: `${kpi.completion_rate}%` },
              { label: 'Tarefas concluídas', value: kpi.done_tasks },
              { label: 'Tarefas em aberto', value: kpi.open_tasks },
              { label: 'Em atraso', value: kpi.overdue_tasks, alert: kpi.overdue_tasks > 0 },
              { label: 'Prazo nos próximos 7 dias', value: kpi.due_this_week },
            ].map((k) => (
              <div key={k.label} className={`brutal bg-ink-900 p-3 ${k.alert ? 'border-l-2 border-l-rose' : ''}`}>
                <div className="mono-label">{k.label}</div>
                <div className={`text-2xl font-bold mt-1 ${k.alert ? 'text-rose' : 'text-ink-100'}`}>{k.value}</div>
              </div>
            ))}
          </div>
        )}

        {ov && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-3">
            <Panel title="Evolução semanal · tarefas concluídas (histórico real)">
              <div className="h-[240px] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ov.charts.weekly_completed}>
                    <CartesianGrid stroke="#1f242e" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={false} tickLine={false} width={24} />
                    <Tooltip {...tooltipStyle} />
                    <Area type="monotone" dataKey="value" name="Concluídas" stroke="#d4ff3f" strokeWidth={2} fill="#d4ff3f" fillOpacity={0.16} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Progresso por projeto (%) · comparação">
              <div className="h-[240px] p-3">
                {ov.charts.project_progress.length === 0 ? <Empty title="Sem projetos" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ov.charts.project_progress} layout="vertical" margin={{ left: 10, right: 20 }}>
                      <CartesianGrid stroke="#1f242e" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: '#7b869a', fontSize: 10 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#a8b2c4', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} />
                      <Bar dataKey="value" name="Progresso" fill="#4cc9f0" barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Panel>
          </div>
        )}

        <Panel title={`Explorador de métricas${projectId ? ' · filtrado por projeto' : ''}`} action={<BarChart3 size={13} className="text-ink-500" />}>
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Select value={metric} onChange={(e) => setMetric(e.target.value)} className="w-[320px]">
                {METRICS.map((m) => <option key={m.metric} value={m.metric}>{m.label}</option>)}
              </Select>
              <Select value={type} onChange={(e) => setType(e.target.value)} className="w-[160px]">
                <option value="bar">Barras</option><option value="line">Linhas</option><option value="area">Área</option>
                <option value="pie">Circular (1 série)</option><option value="radar">Radar</option>
              </Select>
              <span className="text-[11px] text-ink-500 self-center">Dados reais · sem previsões nesta vista</span>
            </div>
            <div className="h-[320px]">
              <MetricChart data={custom} type={type} />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
