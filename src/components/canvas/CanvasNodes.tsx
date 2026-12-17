import { createContext, useContext, useEffect, useState } from 'react'
import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react'
import { RefreshCw } from 'lucide-react'
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, fmtDate } from '../../lib/api'
import { useUI } from '../../lib/store'
import type { CanvasNodeData, ChartData } from '../../lib/types'

export type OVFlowNode = Node<CanvasNodeData, string>

export interface CanvasActions {
  onResize: (id: string, p: { x: number; y: number; width: number; height: number }) => void
  onResizeEnd: (id: string, p: { x: number; y: number; width: number; height: number }) => void
}

export const CanvasCtx = createContext<CanvasActions>({ onResize: () => {}, onResizeEnd: () => {} })

const PIE_COLORS = ['#7b869a', '#4cc9f0', '#fb7185', '#d4ff3f', '#fbbf24', '#a78bfa']

function ChartView({ metric }: { metric: string }) {
  const [data, setData] = useState<ChartData | null>(null)
  const [err, setErr] = useState(false)
  const [tick, setTick] = useState(0)
  const dataRev = useUI((s) => s.dataRev)

  useEffect(() => {
    let alive = true
    api.chart(metric).then((d) => { if (alive) { setData(d); setErr(false) } }).catch(() => alive && setErr(true))
    return () => { alive = false }
  }, [metric, tick, dataRev])

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 20000)
    const onFocus = () => setTick((x) => x + 1)
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [])

  if (err) return <div className="text-[11px] text-rose p-2">Sem dados disponíveis.</div>
  if (!data) return <div className="text-[11px] text-ink-500 p-2">A carregar dados…</div>
  const series = data.series as Record<string, string | number>[]
  const isPie = ['task_status', 'task_priority', 'project_status'].includes(metric)
  const tooltip = {
    contentStyle: { background: '#11141a', border: '1px solid #2c3340', borderRadius: 0, fontSize: 10, color: '#e6ebf2' },
    labelStyle: { color: '#a8b2c4', fontSize: 10 },
    itemStyle: { color: '#e6ebf2' },
    cursor: { fill: 'rgba(76,201,240,0.08)', stroke: '#2c3340' },
  }

  return (
    <div className="w-full h-full flex flex-col p-2 nodrag">
      <div className="flex items-center justify-between mb-1 shrink-0">
        <span className="font-mono text-[9px] uppercase tracking-wider text-ink-400">{data.title || metric}</span>
        <button onClick={() => setTick((x) => x + 1)} title="Atualizar dados" className="text-ink-500 hover:text-acid cursor-pointer"><RefreshCw size={11} /></button>
      </div>
      {series.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-[11px] text-ink-500">Sem dados para mostrar.</div>
      ) : (
        <div className="flex-1 min-h-0">
          {isPie ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={series} dataKey="value" nameKey="name" innerRadius="38%" outerRadius="72%" paddingAngle={2} stroke="none">
                  {series.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip {...tooltip} />
                <Legend wrapperStyle={{ fontSize: 10, color: '#a8b2c4' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : metric === 'project_health' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ left: -18, right: 4, top: 4 }}>
                <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltip} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="real" name="Real" fill="#d4ff3f" barSize={12} />
                <Bar dataKey="planeado" name="Planeado" fill="#4cc9f0" barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          ) : metric === 'tasks_by_project' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ left: -18, right: 4, top: 4 }}>
                <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltip} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="done" name="Concluídas" stackId="a" fill="#d4ff3f" barSize={20} />
                <Bar dataKey="open" name="Abertas" stackId="a" fill="#4cc9f0" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ left: -18, right: 4, top: 4 }}>
                <XAxis dataKey="name" tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={{ stroke: '#2c3340' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#7b869a', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltip} />
                <Bar dataKey="value" name="Valor" fill="#d4ff3f" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
    </div>
  )
}

const labelCls = 'font-mono text-[8px] uppercase tracking-[0.16em] opacity-60'

export default function OVNode({ id, data, selected, type }: NodeProps<OVFlowNode>) {
  const actions = useContext(CanvasCtx)
  const bg = data.color || '#1e293b'
  const text = (data.text ?? data.title ?? '') as string

  if (type === 'group') {
    const members = Array.isArray(data.memberIds) ? (data.memberIds as string[]) : []
    return (
      <div className="ov-node w-full h-full relative" data-node-type="group"
        style={{ border: `1px dashed ${selected ? '#d4ff3f' : '#4cc9f0'}`, background: 'rgba(76,201,240,0.05)' }}>
        <div className="absolute -top-[20px] left-0 flex items-center gap-1.5 whitespace-nowrap">
          <span className="bg-ink-950/90 border border-cyan/40 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cyan">{String(data.title || 'Grupo')}</span>
          <span className="font-mono text-[9px] text-ink-500">{members.length} elemento(s) · arraste para mover</span>
        </div>
      </div>
    )
  }

  let body: React.ReactNode
  if (type === 'chart') {
    body = (
      <div className="w-full h-full bg-[#0d1015] border border-ink-600">
        <ChartView metric={(data.metric as string) || 'weekly_completed'} />
      </div>
    )
  } else if (type === 'heading') {
    body = (
      <div className="w-full h-full flex items-center px-4 border-l-4 border-acid" style={{ background: bg }}>
        <span className="text-[16px] font-semibold tracking-tight text-ink-100 break-words">{text || 'Título'}</span>
      </div>
    )
  } else if (type === 'sticky') {
    body = (
      <div className="w-full h-full p-3 overflow-hidden" style={{ background: bg, border: '1px solid rgba(255,255,255,0.14)', boxShadow: '3px 3px 0 0 #000' }}>
        <div className="whitespace-pre-wrap text-[13px] leading-snug text-ink-100 break-words">{text || 'Nota…'}</div>
      </div>
    )
  } else if (type === 'text') {
    body = (
      <div className="w-full h-full p-3 overflow-hidden" style={{ background: bg }}>
        <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-100 break-words">{text || 'Texto livre…'}</div>
      </div>
    )
  } else if (type === 'shape') {
    body = (
      <div className="w-full h-full flex items-center justify-center p-3 text-center" style={{ background: bg, border: '2px solid rgba(255,255,255,0.35)' }}>
        <span className="text-[13px] font-medium text-ink-100 break-words">{text || 'Forma'}</span>
      </div>
    )
  } else if (type === 'project') {
    body = (
      <div className="w-full h-full p-3 overflow-hidden" style={{ background: bg, border: '1px solid rgba(212,255,63,0.35)' }}>
        <div className={labelCls}>Projeto</div>
        <div className="text-[14px] font-semibold text-ink-100 mt-1 break-words">{text || 'Projeto'}</div>
        {data.status ? <div className="text-[10px] text-ink-300 mt-2 font-mono">{String(data.status)}</div> : null}
      </div>
    )
  } else if (type === 'task') {
    body = (
      <div className="w-full h-full p-3 overflow-hidden" style={{ background: bg, border: '1px solid rgba(76,201,240,0.35)' }}>
        <div className={labelCls}>Tarefa</div>
        <div className="text-[12.5px] font-medium text-ink-100 mt-1 leading-snug break-words">{text || 'Tarefa'}</div>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {data.status && <span className="font-mono text-[9px] px-1 border border-white/20 text-ink-200">{String(data.status)}</span>}
          {data.priority && <span className="font-mono text-[9px] px-1 border border-white/20 text-ink-200">{String(data.priority)}</span>}
          {data.due_date && <span className="font-mono text-[9px] text-ink-300">{fmtDate(String(data.due_date))}</span>}
        </div>
      </div>
    )
  } else {
    body = (
      <div className="w-full h-full p-3 overflow-hidden" style={{ background: bg }}>
        <div className="text-[13px] text-ink-100 break-words">{text}</div>
      </div>
    )
  }

  return (
    <div className="ov-node w-full h-full relative" data-node-type={type}>
      <NodeResizer
        isVisible={selected}
        minWidth={120}
        minHeight={56}
        lineClassName="!border-acid"
        handleClassName="!w-2 !h-2 !bg-acid !border-ink-950 !rounded-none"
        onResize={(_, p) => actions.onResize(id, p)}
        onResizeEnd={(_, p) => actions.onResizeEnd(id, p)}
      />
      {body}
      <Handle type="target" position={Position.Left} id="t-left" />
      <Handle type="target" position={Position.Top} id="t-top" />
      <Handle type="source" position={Position.Right} id="s-right" />
      <Handle type="source" position={Position.Bottom} id="s-bottom" />
    </div>
  )
}
