import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export const PRIORITY_LABEL: Record<string, string> = { low: 'Baixa', medium: 'Média', high: 'Alta', critical: 'Crítica' }
export const STATUS_LABEL: Record<string, string> = {
  planning: 'Planeamento', active: 'Ativo', on_hold: 'Em pausa', completed: 'Concluído', archived: 'Arquivado',
  todo: 'A fazer', in_progress: 'Em progresso', blocked: 'Bloqueado', done: 'Concluído',
}
export const PRIORITY_COLOR: Record<string, string> = {
  low: '#7b869a', medium: '#4cc9f0', high: '#fbbf24', critical: '#fb7185',
}
export const STATUS_COLOR: Record<string, string> = {
  todo: '#7b869a', in_progress: '#4cc9f0', blocked: '#fb7185', done: '#d4ff3f',
  planning: '#7b869a', active: '#4cc9f0', on_hold: '#fbbf24', completed: '#d4ff3f', archived: '#4a5364',
}

export function Badge({ children, color = '#7b869a', solid = false }: { children: ReactNode; color?: string; solid?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider whitespace-nowrap"
      style={solid ? { background: color, color: '#08090b' } : { color, border: `1px solid ${color}55`, background: `${color}14` }}
    >
      {children}
    </span>
  )
}

export function PriorityBadge({ p }: { p: string }) {
  return <Badge color={PRIORITY_COLOR[p] || '#7b869a'}>{PRIORITY_LABEL[p] || p}</Badge>
}
export function StatusBadge({ s }: { s: string }) {
  return <Badge color={STATUS_COLOR[s] || '#7b869a'}>{STATUS_LABEL[s] || s}</Badge>
}

export function Progress({ value, color = '#d4ff3f', height = 6 }: { value: number; color?: string; height?: number }) {
  return (
    <div className="w-full bg-ink-800 overflow-hidden" style={{ height }}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.5, ease: 'easeOut' }} style={{ height, background: color }} />
    </div>
  )
}

export function Btn({ children, onClick, variant = 'default', type = 'button', disabled, className = '', title }: {
  children: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'outline'
  type?: 'button' | 'submit'; disabled?: boolean; className?: string; title?: string
}) {
  const styles: Record<string, string> = {
    primary: 'bg-acid text-ink-950 border-acid hover:bg-[#e2ff70] font-semibold',
    default: 'bg-ink-800 text-ink-100 border-ink-600 hover:border-ink-500 hover:bg-ink-700',
    outline: 'bg-transparent text-ink-100 border-ink-600 hover:border-acid hover:text-acid',
    ghost: 'bg-transparent text-ink-300 border-transparent hover:text-ink-100 hover:bg-ink-800',
    danger: 'bg-[#2a1116] text-rose border-[#5b2530] hover:bg-[#3a161d]',
  }
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${styles[variant]} ${className}`}>
      {children}
    </button>
  )
}

export function Panel({ children, className = '', title, action }: { children: ReactNode; className?: string; title?: string; action?: ReactNode }) {
  return (
    <div className={`brutal hud ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-ink-700">
          <span className="mono-label">{title}</span>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}

export function Modal({ open, onClose, title, children, width = 560 }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
          <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }}
            className="brutal bg-ink-900 max-h-[90vh] flex flex-col w-full" style={{ maxWidth: width }}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-700">
              <h3 className="text-sm font-semibold tracking-wide">{title}</h3>
              <button onClick={onClose} className="text-ink-400 hover:text-ink-100 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="p-4 overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mono-label block mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-ink-500 mt-1">{hint}</span>}
    </label>
  )
}

export const inputCls = 'bg-ink-950 border border-ink-700 px-2.5 py-1.5 text-sm text-ink-100 outline-none focus:border-acid transition-colors placeholder:text-ink-500'

// Only add w-full when the caller did not pass an explicit width class.
const withWidth = (cls?: string) => (cls && /(^|\s)w-/.test(cls) ? cls : `w-full ${cls || ''}`)

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${withWidth(props.className)}`} />
}
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${withWidth(props.className)}`} />
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} ${withWidth(props.className)}`} />
}

export function Empty({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 text-ink-400">
      {icon && <div className="mb-3 text-ink-600">{icon}</div>}
      <div className="text-sm font-medium text-ink-300">{title}</div>
      {hint && <div className="text-xs mt-1 max-w-md">{hint}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight display">{title}</h1>
        {subtitle && <p className="text-xs text-ink-400 mt-1">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}
