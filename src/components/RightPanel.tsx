import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Send, Square, Trash2, History, SlidersHorizontal, WifiOff, RotateCcw, Wrench, Check, X, FileText, ShieldAlert } from 'lucide-react'
import { api, ApiError, uid } from '../lib/api'
import { useUI } from '../lib/store'
import type { CanvasNode, ChatSource, ChatToolTrace, Project, Proposal } from '../lib/types'
import { Badge, Btn, Input, Select } from './ui'

const COLORS = ['#1e293b', '#312e81', '#3b0764', '#064e3b', '#78350f', '#881337', '#0c4a6e', '#27272a']

interface Msg { role: 'user' | 'assistant'; content: string }

function LiteText({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 text-[12.5px] leading-relaxed text-ink-200">
      {text.split('\n').map((line, i) => {
        const clean = line.replace(/\*\*(.+?)\*\*/g, '$1')
        if (/^\s*<!--/.test(line)) return null
        if (!line.trim()) return <div key={i} className="h-1" />
        if (/^#{1,3}\s/.test(line)) return <div key={i} className="font-semibold text-ink-100 pt-1">{clean.replace(/^#+\s/, '')}</div>
        if (/^\s*[-*•]\s/.test(line)) return <div key={i} className="pl-2 border-l border-ink-700">{clean.replace(/^\s*[-*•]\s/, '')}</div>
        return <div key={i}>{clean}</div>
      })}
    </div>
  )
}

export default function RightPanel() {
  const open = useUI((s) => s.rightOpen)
  const tab = useUI((s) => s.rightTab)
  const setTab = useUI((s) => s.setRightTab)
  const ai = useUI((s) => s.aiStatus)
  const refreshAi = useUI((s) => s.refreshAiStatus)

  if (!open) return null
  return (
    <aside className="w-[360px] shrink-0 h-full bg-ink-900 border-l border-ink-700 flex flex-col">
      <div className="flex border-b border-ink-700">
        <button onClick={() => setTab('ai')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs cursor-pointer transition-colors ${tab === 'ai' ? 'text-acid border-b-2 border-acid bg-ink-850' : 'text-ink-400 hover:text-ink-200'}`}>
          <Bot size={14} /> Assistente IA
        </button>
        <button onClick={() => setTab('props')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs cursor-pointer transition-colors ${tab === 'props' ? 'text-acid border-b-2 border-acid bg-ink-850' : 'text-ink-400 hover:text-ink-200'}`}>
          <SlidersHorizontal size={14} /> Propriedades
        </button>
      </div>
      {tab === 'ai' ? <ChatTab connected={!!ai?.connected} aiError={ai?.error || null} onRetry={refreshAi} /> : <PropsTab />}
    </aside>
  )
}

function PropsTab() {
  const node = useUI((s) => s.selectedNode)
  const updater = useUI((s) => s.nodeUpdater)
  if (!node) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 text-ink-400">
        <SlidersHorizontal size={22} className="text-ink-600 mb-2" />
        <div className="text-xs">Nenhum elemento selecionado.</div>
        <div className="text-[11px] mt-1 text-ink-500">Selecione um elemento no canvas para editar texto, cor, posição e tamanho.</div>
      </div>
    )
  }
  const patch = (p: Partial<CanvasNode>) => updater?.(node.id, p)
  const setData = (key: string, value: unknown) => patch({ data: { ...node.data, [key]: value } })
  const text = (node.data.text ?? node.data.title ?? '') as string
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <Badge color="#d4ff3f">{node.type}</Badge>
        <span className="font-mono text-[10px] text-ink-500">{node.id}</span>
      </div>
      {node.type !== 'chart' && (
        <div>
          <div className="mono-label mb-1">{node.type === 'project' || node.type === 'task' ? 'Título' : 'Texto'}</div>
          <textarea value={text} rows={node.type === 'sticky' || node.type === 'text' || node.type === 'swot' ? 5 : 2}
            onChange={(e) => setData(node.data.title !== undefined && node.data.text === undefined ? 'title' : 'text', e.target.value)}
            className="w-full bg-ink-950 border border-ink-700 px-2.5 py-1.5 text-sm outline-none focus:border-acid resize-y" />
        </div>
      )}
      <div>
        <div className="mono-label mb-1">Cor</div>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button key={c} onClick={() => setData('color', c)} title={c}
              className={`w-7 h-7 border cursor-pointer ${node.data.color === c ? 'border-acid ring-1 ring-acid' : 'border-ink-600'}`}
              style={{ background: c }} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="mono-label block mb-1">Posição X</span>
          <Input type="number" value={Math.round(node.x)} onChange={(e) => patch({ x: Number(e.target.value) })} /></label>
        <label><span className="mono-label block mb-1">Posição Y</span>
          <Input type="number" value={Math.round(node.y)} onChange={(e) => patch({ y: Number(e.target.value) })} /></label>
        <label><span className="mono-label block mb-1">Largura</span>
          <Input type="number" min={80} value={Math.round(node.width)} onChange={(e) => patch({ width: Math.max(80, Number(e.target.value)) })} /></label>
        <label><span className="mono-label block mb-1">Altura</span>
          <Input type="number" min={40} value={Math.round(node.height)} onChange={(e) => patch({ height: Math.max(40, Number(e.target.value)) })} /></label>
      </div>
      <p className="text-[11px] text-ink-500">As alterações são guardadas automaticamente. Use Delete no canvas para remover o elemento.</p>
    </div>
  )
}

export function ChatTab({ connected, aiError, onRetry }: { connected: boolean; aiError: string | null; onRetry: () => void }) {
  const ai = useUI((s) => s.aiStatus)
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const nav = useNavigate()
  const [sources, setSources] = useState<ChatSource[]>([])
  const [toolTrace, setToolTrace] = useState<ChatToolTrace[]>([])
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [deciding, setDeciding] = useState<number | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState<string>('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [convId, setConvId] = useState<number | null>(null)
  const [history, setHistory] = useState<{ id: number; title: string; project_id: number | null; updated_at: string }[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [model, setModel] = useState<string>('')
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => { api.projects().then(setProjects).catch(() => {}) }, [])
  useEffect(() => { api.conversations().then(setHistory).catch(() => {}) }, [convId])
  useEffect(() => { if (ai?.configured_model) setModel(ai.configured_model) }, [ai?.configured_model])
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }) }, [messages])

  const send = async (text?: string) => {
    const content = (text ?? input).trim()
    if (!content || busy) return
    setError(null)
    setInput('')
    setMessages((m) => [...m, { role: 'user', content }, { role: 'assistant', content: '' }])
    setSources([]); setToolTrace([])
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, project_id: projectId ? Number(projectId) : null }),
        signal: controller.signal,
      })
      if (!res.ok) {
        let msg = `Erro ${res.status}`
        try { const j = await res.json(); msg = j.detail || msg } catch { /* ignore */ }
        setMessages((m) => m.slice(0, -1))
        setError(msg)
        return
      }
      const reader = res.body!.getReader()
      const dec = new TextDecoder()
      let buf = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const parts = buf.split('\n\n')
        buf = parts.pop() || ''
        for (const part of parts) {
          const line = part.split('\n').find((l) => l.startsWith('data: '))
          if (!line) continue
          const ev = JSON.parse(line.slice(6))
          if (ev.type === 'meta') { setConvId(ev.conversation_id); if (ev.sources?.length) setSources(ev.sources) }
          if (ev.type === 'token') {
            setMessages((m) => {
              const copy = [...m]
              copy[copy.length - 1] = { role: 'assistant', content: copy[copy.length - 1].content + ev.text }
              return copy
            })
          }
          if (ev.type === 'reset') {
            setMessages((m) => {
              const copy = [...m]
              copy[copy.length - 1] = { role: 'assistant', content: '' }
              return copy
            })
          }
          if (ev.type === 'tool') {
            const tool = ev.tool as ChatToolTrace
            setToolTrace((list) => [...list, tool])
          }
          if (ev.type === 'proposal') {
            const prop = ev.proposal as Proposal
            setProposals((list) => (list.some((x) => x.id === prop.id) ? list : [...list, prop]))
          }
          if (ev.type === 'done') {
            if (ev.sources?.length) setSources(ev.sources)
          }
          if (ev.type === 'error') setError(ev.message)
        }
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message || 'Falha de ligação à IA')
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  const stop = () => abortRef.current?.abort()

  const loadConversation = async (id: number) => {
    const c = await api.conversation(id)
    setMessages(c.messages.map((m) => ({ role: m.role as Msg['role'], content: m.content })))
    setConvId(id)
    setProposals(c.proposals || [])
    setSources([]); setToolTrace([])
    setShowHistory(false)
  }

  const decideProposal = async (p: Proposal, approve: boolean) => {
    setDeciding(p.id)
    try {
      const r = approve ? await api.approveProposal(p.id) : await api.rejectProposal(p.id)
      setProposals((list) => list.map((x) => (x.id === p.id ? r.proposal : x)))
      if (approve) {
        if (r.proposal.status === 'approved') notify('Ação executada', r.proposal.result || r.proposal.summary, 'success')
        else notify('A ação não foi executada', r.proposal.result || 'Falhou a validação.', 'error')
        bumpData()
      } else {
        notify('Proposta rejeitada', p.summary, 'info')
      }
    } catch (e) {
      notify('Erro', (e as Error).message, 'error')
    } finally { setDeciding(null) }
  }

  const changeModel = async (name: string) => {
    setModel(name)
    try { await api.saveSettings({ model: name }); useUI.getState().refreshAiStatus() } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível mudar o modelo')
    }
  }

  const suggestions = projectId
    ? ['Analisa este projeto e encontra problemas.', 'Compara o plano inicial com o estado atual.', 'Recomenda as próximas prioridades.']
    : ['Resume o estado de todos os projetos.', 'Que projetos estão em risco e porquê?', 'Sugere melhorias de planeamento.']

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* controls */}
      <div className="p-3 border-b border-ink-700 space-y-2">
        <div className="flex gap-2">
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="text-[11px] py-1">
            <option value="">Contexto global</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select value={model} onChange={(e) => changeModel(e.target.value)} className="text-[11px] py-1" title="Modelo Ollama">
            {!(ai?.models || []).some((m) => m.name === model) && <option value={model}>{model || 'modelo'}</option>}
            {(ai?.models || []).filter((m) => !m.capabilities.includes('embedding')).map((m) => (
              <option key={m.name} value={m.name}>{m.name}</option>
            ))}
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-1 text-[11px] text-ink-400 hover:text-ink-100 cursor-pointer">
            <History size={12} /> Histórico
          </button>
          <button onClick={() => { setMessages([]); setConvId(null); setError(null); setProposals([]); setSources([]); setToolTrace([]) }}
            className="flex items-center gap-1 text-[11px] text-ink-400 hover:text-ink-100 cursor-pointer ml-auto">
            <Trash2 size={12} /> Nova conversa
          </button>
        </div>
        {showHistory && (
          <div className="max-h-40 overflow-y-auto border border-ink-700 bg-ink-950 divide-y divide-ink-800">
            {history.length === 0 && <div className="p-2 text-[11px] text-ink-500">Sem conversas guardadas.</div>}
            {history.map((c) => (
              <button key={c.id} onClick={() => loadConversation(c.id)}
                className="w-full text-left px-2 py-1.5 text-[11px] text-ink-300 hover:bg-ink-800 flex items-center justify-between gap-2 cursor-pointer">
                <span className="truncate">{c.title}</span>
                <span className="font-mono text-[9px] text-ink-500 shrink-0">{c.updated_at.slice(5, 16).replace('T', ' ')}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!connected && (
        <div className="m-3 p-3 border border-[#5b2530] bg-[#2a1116] text-[12px] space-y-2">
          <div className="flex items-center gap-2 text-rose font-medium"><WifiOff size={14} /> Ollama não está ligado</div>
          <div className="text-ink-300 text-[11px]">{aiError || 'Verifique se o Ollama está em execução e se o endpoint está correto nas Definições.'}</div>
          <Btn onClick={onRetry} variant="outline" className="text-[11px]"><RotateCcw size={12} /> Testar ligação</Btn>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && (
          <div className="text-center pt-6 space-y-3">
            <div className="mx-auto w-10 h-10 border border-ink-700 bg-ink-850 flex items-center justify-center"><Bot size={18} className="text-acid" /></div>
            <div className="text-xs text-ink-300">Assistente estratégico com os teus dados reais.</div>
            <div className="text-[11px] text-ink-500">Distingue factos, estimativas e previsões. Nunca inventa progresso.</div>
            <div className="space-y-1.5 pt-2">
              {suggestions.map((s) => (
                <button key={s} disabled={!connected} onClick={() => send(s)}
                  className="block w-full text-left text-[11px] px-2.5 py-2 border border-ink-700 bg-ink-850 hover:border-ink-500 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-ink-300">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`anim-in ${m.role === 'user' ? 'pl-8' : 'pr-2'}`}>
            {m.role === 'user' ? (
              <div className="bg-ink-800 border border-ink-600 px-3 py-2 text-[12.5px] text-ink-100">{m.content}</div>
            ) : (
              <div className="border-l-2 border-acid pl-3 py-0.5">
                {m.content ? <LiteText text={m.content} /> : <span className="text-[11px] text-ink-500 pulse-dot">a pensar…</span>}
              </div>
            )}
          </div>
        ))}
        {toolTrace.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {toolTrace.map((t, i) => (
              <span key={i} title={t.summary || t.tool}
                className={`inline-flex items-center gap-1 font-mono text-[9px] px-1.5 py-0.5 border ${t.status === 'pending_approval' ? 'border-amber/50 text-amber' : t.status === 'executed' ? 'border-cyan/40 text-cyan' : 'border-ink-600 text-ink-400'}`}>
                <Wrench size={9} /> {t.tool} {t.status === 'pending_approval' ? '→ aprovação' : t.status === 'executed' ? '✓' : ''}
              </span>
            ))}
          </div>
        )}
        {proposals.length > 0 && (
          <div className="space-y-2">
            <div className="mono-label flex items-center gap-1"><ShieldAlert size={10} /> Ações propostas pela IA</div>
            {proposals.map((p) => (
              <div key={p.id} className={`border p-2.5 text-[11.5px] ${p.status === 'pending' ? 'border-amber/50 bg-[#221a0a]' : p.status === 'approved' ? 'border-acid/40 bg-ink-850' : 'border-ink-700 bg-ink-850 opacity-70'}`}>
                <div className="flex items-start gap-1.5">
                  <span className="font-mono text-[9px] text-ink-500 mt-0.5">#{p.id}</span>
                  <div className="flex-1 text-ink-100 font-medium leading-snug">{p.summary}</div>
                </div>
                <div className="font-mono text-[9px] text-ink-500 mt-1">ferramenta: {p.tool}</div>
                {p.status === 'pending' ? (
                  <div className="flex gap-1.5 mt-2">
                    <button onClick={() => decideProposal(p, true)} disabled={deciding === p.id}
                      className="flex items-center gap-1 bg-acid text-ink-950 px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"><Check size={12} /> {deciding === p.id ? '…' : 'Aprovar e executar'}</button>
                    <button onClick={() => decideProposal(p, false)} disabled={deciding === p.id}
                      className="flex items-center gap-1 border border-ink-600 px-2.5 py-1 text-[11px] text-ink-300 hover:border-rose hover:text-rose cursor-pointer disabled:opacity-50"><X size={12} /> Rejeitar</button>
                  </div>
                ) : (
                  <div className={`mt-1.5 text-[11px] ${p.status === 'approved' ? 'text-acid' : p.status === 'failed' ? 'text-rose' : 'text-ink-400'}`}>
                    {p.status === 'approved' ? 'Executada' : p.status === 'rejected' ? 'Rejeitada' : 'Falhou'}{p.result ? ` — ${p.result}` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {sources.length > 0 && (
          <div className="space-y-1">
            <div className="mono-label flex items-center gap-1"><FileText size={10} /> Fontes utilizadas</div>
            {sources.map((s) => (
              <button key={s.index} onClick={() => nav('/knowledge')}
                className="w-full text-left flex items-start gap-1.5 text-[11px] text-ink-300 hover:text-ink-100 cursor-pointer border border-ink-800 bg-ink-850 px-2 py-1.5">
                <span className="font-mono text-[9px] text-acid mt-0.5">[Fonte {s.index}]</span>
                <span className="flex-1 truncate">{s.title}</span>
                <span className="font-mono text-[9px] text-ink-500 shrink-0">{s.method === 'semantic' ? `sem ${Math.round(s.score * 100)}%` : 'palavras'}</span>
              </button>
            ))}
          </div>
        )}
        {error && <div className="text-[11px] text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
      </div>

      <div className="p-3 border-t border-ink-700">
        <div className="flex gap-2 items-end">
          <textarea value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            rows={2} placeholder="Pergunta ou pede um plano…" disabled={!connected}
            className="flex-1 bg-ink-950 border border-ink-700 px-2.5 py-2 text-xs outline-none focus:border-acid resize-none disabled:opacity-50 placeholder:text-ink-500" />
          {busy ? (
            <button onClick={stop} title="Parar" className="bg-rose text-ink-950 p-2 cursor-pointer"><Square size={14} /></button>
          ) : (
            <button onClick={() => send()} disabled={!connected || !input.trim()} title="Enviar"
              className="bg-acid text-ink-950 p-2 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"><Send size={14} /></button>
          )}
        </div>
        <div className="text-[10px] text-ink-500 mt-1.5 font-mono">
          {ai?.connected ? `${ai.configured_model} · ferramentas + RAG · contexto por projeto` : 'Sem modelo ativo'}
        </div>
      </div>
    </div>
  )
}
