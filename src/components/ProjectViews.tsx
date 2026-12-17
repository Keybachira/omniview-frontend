import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, GanttChart } from 'lucide-react'
import type { Milestone, ProjectDetail as PD, Task } from '../lib/types'
import { Empty, Panel, STATUS_COLOR, STATUS_LABEL } from './ui'

function dParse(s?: string | null): Date | null {
  if (!s) return null
  const parts = s.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null
  const d = new Date(parts[0], parts[1] - 1, parts[2])
  return Number.isNaN(d.getTime()) ? null : d
}
function dIso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dd}`
}
function dAdd(d: Date, n: number): Date { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n) }
function dDiff(a: Date, b: Date): number {
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000)
}
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export function GanttTab({ p, onEdit }: { p: PD; onEdit: (t: Task) => void }) {
  const rows = useMemo(() => {
    const out: { task: Task; start: Date; end: Date }[] = []
    p.tasks.forEach((t) => {
      const due = dParse(t.due_date)
      const start = dParse(t.start_date)
      const s = start || due
      const e = due || start
      if (s && e) out.push({ task: t, start: s <= e ? s : e, end: s <= e ? e : s })
    })
    return out.sort((a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime())
  }, [p])

  if (rows.length === 0) {
    return <Panel><Empty title="Gantt sem dados" hint="Defina datas de início e/ou prazo nas tarefas para ver a linha temporal." icon={<GanttChart size={26} />} /></Panel>
  }

  const today = new Date()
  const allMin = rows.reduce((m, r) => Math.min(m, r.start.getTime()), rows[0].start.getTime())
  const allMax = rows.reduce((m, r) => Math.max(m, r.end.getTime()), rows[0].end.getTime())
  const min = dAdd(new Date(allMin), -3)
  let maxBase = allMax
  if (today.getTime() >= min.getTime() && today.getTime() <= dAdd(new Date(allMax), 21).getTime()) maxBase = Math.max(allMax, today.getTime())
  const max = dAdd(new Date(maxBase), 3)
  const DAY = 26
  const totalDays = dDiff(min, max) + 1
  const chartW = totalDays * DAY
  const todayOffset = dDiff(min, today)
  const todayInRange = todayOffset >= 0 && todayOffset < totalDays

  const days = Array.from({ length: totalDays }, (_, i) => {
    const date = dAdd(min, i)
    return { date, iso: dIso(date), isToday: dIso(date) === dIso(today), weekday: (date.getDay() + 6) % 7 }
  })
  const months: { label: string; left: number; days: number }[] = []
  days.forEach((d, i) => {
    const label = d.date.toLocaleDateString('pt-PT', { month: 'short', year: 'numeric' })
    const last = months[months.length - 1]
    if (last && last.label === label) last.days += 1
    else months.push({ label, left: i * DAY, days: 1 })
  })

  return (
    <Panel title={`Gantt · ${rows.length} tarefa(s) com datas · clique numa barra para editar`} action={<GanttChart size={13} className="text-ink-500" />}>
      <div className="overflow-x-auto">
        <div style={{ width: 190 + chartW }}>
          <div className="flex border-b border-ink-700 bg-ink-850 h-6">
            <div className="w-[190px] shrink-0 border-r border-ink-700 px-2 flex items-center mono-label">Tarefa</div>
            <div className="relative" style={{ width: chartW }}>
              {months.map((m) => (
                <div key={m.label} className="absolute top-0 h-full border-l border-ink-700 px-1 font-mono text-[9px] text-ink-400 flex items-center overflow-hidden whitespace-nowrap"
                  style={{ left: m.left, width: m.days * DAY }}>{m.label}</div>
              ))}
            </div>
          </div>
          <div className="flex border-b border-ink-700 bg-ink-850">
            <div className="w-[190px] shrink-0 border-r border-ink-700" />
            <div className="flex" style={{ width: chartW }}>
              {days.map((d) => (
                <div key={d.iso} className={`shrink-0 text-center font-mono text-[9px] py-1 border-l border-ink-800 ${d.isToday ? 'bg-acid/15 text-acid font-bold' : 'text-ink-500'}`} style={{ width: DAY }}>
                  {d.date.getDate()}<div className="text-[7px] opacity-70">{WEEKDAYS[d.weekday]}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative">
            {todayInRange && <div className="absolute top-0 bottom-0 w-px bg-rose z-10 pointer-events-none" style={{ left: 190 + todayOffset * DAY + DAY / 2 }} />}
            {rows.map((r) => {
              const left = dDiff(min, r.start) * DAY
              const width = (dDiff(r.start, r.end) + 1) * DAY
              const color = STATUS_COLOR[r.task.status] || '#7b869a'
              const prog = r.task.status === 'done' ? 100 : r.task.progress || 0
              return (
                <div key={r.task.id} className="flex items-stretch border-b border-ink-800 h-[34px]">
                  <div className={`w-[190px] shrink-0 border-r border-ink-700 px-2 flex items-center gap-1.5 text-[11px] truncate bg-ink-900 ${r.task.status === 'done' ? 'text-ink-500 line-through' : 'text-ink-200'}`}>
                    <span className="w-1.5 h-1.5 shrink-0" style={{ background: color }} />
                    <span className="truncate" title={r.task.title}>{r.task.title}</span>
                  </div>
                  <div className="relative shrink-0" style={{ width: chartW, backgroundImage: `repeating-linear-gradient(to right, #1a1f28 0 1px, transparent 1px ${DAY}px)` }}>
                    <button onClick={() => onEdit(r.task)}
                      title={`${r.task.title} · ${dIso(r.start)} → ${dIso(r.end)} · ${STATUS_LABEL[r.task.status]} · ${prog}%`}
                      className="absolute top-[6px] h-[22px] border cursor-pointer hover:brightness-125 transition-[filter] overflow-hidden text-left"
                      style={{ left, width: Math.max(width, 10), borderColor: color, background: `${color}33` }}>
                      <span className="absolute left-0 top-0 bottom-0 opacity-30" style={{ width: `${prog}%`, background: color }} />
                      {width >= 70 && <span className="relative z-10 px-1.5 text-[9.5px] text-ink-100 whitespace-nowrap">{r.task.assignee || r.task.title}</span>}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="px-3 py-2 text-[10px] text-ink-500 font-mono">{dIso(min)} → {dIso(max)} · linha vermelha = hoje · tarefas sem nenhuma data não aparecem aqui</div>
    </Panel>
  )
}

export function CalendarTab({ p, onEdit }: { p: PD; onEdit: (t: Task) => void }) {
  const initial = useMemo(() => {
    const dates = p.tasks.map((t) => dParse(t.due_date)).filter(Boolean) as Date[]
    const base = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  }, [p])
  const [cursor, setCursor] = useState(initial)
  useEffect(() => { setCursor(initial) }, [initial])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7
  const cells: (Date | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const tasksByDay = new Map<string, Task[]>()
  p.tasks.forEach((t) => {
    const d = dParse(t.due_date)
    if (!d) return
    const k = dIso(d)
    tasksByDay.set(k, [...(tasksByDay.get(k) || []), t])
  })
  const milestonesByDay = new Map<string, Milestone[]>()
  p.milestones.forEach((m) => {
    const d = dParse(m.due_date)
    if (!d) return
    const k = dIso(d)
    milestonesByDay.set(k, [...(milestonesByDay.get(k) || []), m])
  })
  const todayIso = dIso(new Date())
  const monthLabel = cursor.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })
  const undated = p.tasks.filter((t) => !t.due_date).length

  return (
    <Panel title="Calendário · prazos de tarefas e milestones" action={
      <div className="flex items-center gap-1">
        <button onClick={() => setCursor(new Date(year, month - 1, 1))} className="p-1 border border-ink-700 text-ink-400 hover:text-acid cursor-pointer" title="Mês anterior"><ChevronLeft size={13} /></button>
        <button onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="px-2 py-1 border border-ink-700 text-[11px] text-ink-300 hover:text-acid cursor-pointer">Hoje</button>
        <button onClick={() => setCursor(new Date(year, month + 1, 1))} className="p-1 border border-ink-700 text-ink-400 hover:text-acid cursor-pointer" title="Mês seguinte"><ChevronRight size={13} /></button>
      </div>
    }>
      <div className="p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm font-semibold capitalize">{monthLabel}</div>
          {undated > 0 && <div className="text-[10px] text-ink-500">{undated} tarefa(s) sem prazo</div>}
        </div>
        <div className="grid grid-cols-7 gap-px bg-ink-700 border border-ink-700">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
            <div key={d} className="bg-ink-850 px-2 py-1.5 font-mono text-[9px] uppercase tracking-wider text-ink-400">{d}</div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} className="bg-ink-950 min-h-[92px]" />
            const iso = dIso(d)
            const isToday = iso === todayIso
            const dayTasks = tasksByDay.get(iso) || []
            const dayMs = milestonesByDay.get(iso) || []
            return (
              <div key={iso} className={`bg-ink-900 min-h-[92px] p-1.5 space-y-1 ${isToday ? 'ring-1 ring-inset ring-acid' : ''}`}>
                <div className={`font-mono text-[10px] ${isToday ? 'text-acid font-bold' : 'text-ink-500'}`}>{d.getDate()}</div>
                {dayMs.map((m) => (
                  <div key={`m${m.id}`} className="flex items-center gap-1 text-[9.5px] text-[#c4b5fd] truncate" title={`Milestone: ${m.title} (${m.status})`}>
                    <Flag size={9} className="shrink-0" /> <span className="truncate">{m.title}</span>
                  </div>
                ))}
                {dayTasks.map((t) => {
                  const late = t.status !== 'done' && iso < todayIso
                  return (
                    <button key={t.id} onClick={() => onEdit(t)} title={`${t.title} · ${STATUS_LABEL[t.status]}${t.assignee ? ` · ${t.assignee}` : ''}`}
                      className={`w-full text-left flex items-center gap-1 px-1 py-0.5 text-[9.5px] border-l-2 bg-ink-850 hover:bg-ink-800 cursor-pointer ${t.status === 'done' ? 'opacity-60' : ''} ${late ? 'text-rose' : 'text-ink-200'}`}
                      style={{ borderLeftColor: late ? '#fb7185' : STATUS_COLOR[t.status] }}>
                      <span className={`truncate ${t.status === 'done' ? 'line-through' : ''}`}>{t.title}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div className="mt-2 text-[10px] text-ink-500">Clique numa tarefa para a editar (datas, estado, progresso).</div>
      </div>
    </Panel>
  )
}
