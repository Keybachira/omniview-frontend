import { useEffect, useRef, useState } from 'react'
import { Check, Download, Upload, RefreshCw, Cpu, DatabaseBackup, Info, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import type { Settings } from '../lib/types'
import { useUI } from '../lib/store'
import { Badge, Btn, Field, Input, PageHeader, Panel, Select } from '../components/ui'

export default function SettingsPage() {
  const notify = useUI((s) => s.notify)
  const ai = useUI((s) => s.aiStatus)
  const refreshAi = useUI((s) => s.refreshAiStatus)
  const bumpData = useUI((s) => s.bumpData)
  const [form, setForm] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [convs, setConvs] = useState<{ id: number; title: string; updated_at: string }[]>([])

  useEffect(() => {
    api.settings().then(setForm).catch((e) => notify('Erro', e.message, 'error'))
    api.conversations().then(setConvs).catch(() => {})
    refreshAi()
  }, [])

  if (!form) return <div className="p-6 text-xs text-ink-400">A carregar definições…</div>

  const save = async (patch?: Partial<Settings>) => {
    setSaving(true)
    try {
      const s = await api.saveSettings(patch || form)
      setForm(s)
      notify('Definições guardadas', undefined, 'success')
      refreshAi()
    } catch (e) { notify('Erro ao guardar', (e as Error).message, 'error') }
    finally { setSaving(false) }
  }

  const test = async () => {
    setTesting(true)
    await save()
    await refreshAi()
    setTesting(false)
  }

  const exportBackup = async () => {
    try {
      const dump = await api.exportAll()
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `omniview-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      notify('Backup exportado', 'Ficheiro JSON guardado no computador.', 'success')
    } catch (e) { notify('Erro no backup', (e as Error).message, 'error') }
  }

  const importBackup = async (file: File) => {
    if (!confirm('Restaurar este backup substitui TODOS os dados atuais. Continuar?')) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      await api.importAll(data)
      notify('Backup restaurado', 'Os dados foram substituídos.', 'success')
      bumpData()
      setTimeout(() => window.location.reload(), 600)
    } catch (e) { notify('Erro ao restaurar', (e as Error).message, 'error') }
  }

  const models = (ai?.models || []).filter((m) => !m.capabilities.includes('embedding'))
  const embeddingModels = (ai?.models || []).filter((m) => m.capabilities.includes('embedding'))

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Settings" subtitle="Motor de IA local (Ollama), monitorização e dados." />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 max-w-[1200px]">
        <Panel title="Motor de IA · Ollama" action={<Cpu size={13} className="text-ink-500" />}>
          <div className="p-4 space-y-3">
            <div className={`flex items-center gap-2 p-2.5 border text-xs ${ai?.connected ? 'border-[#3e5a12] bg-[#141c08] text-acid' : 'border-[#5b2530] bg-[#2a1116] text-rose'}`}>
              <span className={`w-2 h-2 rounded-full ${ai?.connected ? 'bg-acid pulse-dot' : 'bg-rose'}`} />
              {ai?.connected ? `Ligado a ${ai.url} · ${ai.models.length} modelo(s)` : ai?.error || 'Sem ligação ao Ollama'}
            </div>
            <Field label="Endpoint do Ollama"><Input value={form.ollama_url} onChange={(e) => setForm({ ...form, ollama_url: e.target.value })} placeholder="http://localhost:11434" /></Field>
            <Field label="Modelo ativo" hint="Pode trocar de modelo a qualquer momento.">
              <Select value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>
                {!models.some((m) => m.name === form.model) && <option value={form.model}>{form.model}</option>}
                {models.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
              </Select>
            </Field>
            <Field label="Modelo de embeddings (pesquisa semântica / RAG)" hint="Vazio = escolher automaticamente um modelo com capacidade de embedding.">
              <Select value={form.embed_model || ''} onChange={(e) => setForm({ ...form, embed_model: e.target.value })}>
                <option value="">Automático</option>
                {embeddingModels.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
                {form.embed_model && !embeddingModels.some((m) => m.name === form.embed_model) && <option value={form.embed_model}>{form.embed_model}</option>}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`Temperatura: ${form.temperature}`}>
                <input type="range" min={0} max={1.5} step={0.05} value={form.temperature} onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })} className="w-full accent-[#d4ff3f]" />
              </Field>
              <Field label="Contexto (num_ctx)" hint="Tokens de contexto do modelo">
                <Input type="number" min={512} max={131072} step={512} value={form.num_ctx} onChange={(e) => setForm({ ...form, num_ctx: Number(e.target.value) })} />
              </Field>
            </div>
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => save()} disabled={saving}>{saving ? 'A guardar…' : 'Guardar'}</Btn>
              <Btn onClick={test} disabled={testing}><RefreshCw size={13} className={testing ? 'animate-spin' : ''} /> {testing ? 'A testar…' : 'Testar ligação'}</Btn>
            </div>
            {!ai?.connected && (
              <div className="text-[11px] text-ink-400 border border-ink-700 bg-ink-950 p-2.5 leading-relaxed">
                O Ollama não está disponível. O resto da aplicação continua a funcionar (canvas, projetos, analytics, AI Insights).
                Para ativar o assistente: instale <a className="text-acid hover:underline" href="https://ollama.com" target="_blank" rel="noreferrer">Ollama</a> e execute <code className="font-mono text-ink-200">ollama pull llama3.2:3b</code>.
              </div>
            )}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title="Modelos disponíveis neste computador">
            <div className="p-3 space-y-1.5 max-h-[220px] overflow-y-auto">
              {models.length === 0 && <div className="text-[11px] text-ink-500">Nenhum modelo de conversa detetado.</div>}
              {models.map((m) => (
                <div key={m.name} className="flex items-center gap-2 px-2.5 py-2 bg-ink-850 border border-ink-700 text-xs">
                  <span className="truncate flex-1">{m.name}</span>
                  {m.capabilities.map((c) => <Badge key={c} color="#7b869a">{c}</Badge>)}
                  <span className="font-mono text-[10px] text-ink-500">{(m.size / 1e9).toFixed(1)}GB</span>
                  {form.model === m.name ? <Badge color="#d4ff3f" solid><Check size={9} /> ativo</Badge> : (
                    <button onClick={() => save({ model: m.name })} className="text-[10px] text-acid hover:underline cursor-pointer">usar</button>
                  )}
                </div>
              ))}
              {embeddingModels.length > 0 && (
                <div className="text-[10px] text-ink-500 pt-1">Embeddings disponíveis: {embeddingModels.map((m) => m.name).join(', ')}. Usados na pesquisa semântica e no RAG da página Knowledge (reindexe após mudar de modelo).</div>
              )}
            </div>
          </Panel>

          <Panel title="Monitorização inteligente">
            <div className="p-4 space-y-3">
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Recalcular AI Insights quando os dados mudam</span>
                <input type="checkbox" checked={form.monitoring_enabled} onChange={(e) => setForm({ ...form, monitoring_enabled: e.target.checked })} className="accent-[#d4ff3f] w-4 h-4" />
              </label>
              <p className="text-[11px] text-ink-500">O motor de Insights analisa os dados quando são pedidos e guarda em cache enquanto nada muda (hash da versão dos dados). As análises ficam registadas no histórico de eventos.</p>
            </div>
          </Panel>
        </div>

        <Panel title="Backup, exportação e importação" action={<DatabaseBackup size={13} className="text-ink-500" />}>
          <div className="p-4 space-y-3">
            <p className="text-[12px] text-ink-300">A base de dados fica em <code className="font-mono text-ink-100">data/omniview.db</code> no computador. Exporte um backup JSON completo (projetos, tarefas, canvas, notas, definições).</p>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" onClick={exportBackup}><Download size={13} /> Exportar backup JSON</Btn>
              <Btn onClick={() => fileRef.current?.click()}><Upload size={13} /> Importar / restaurar backup</Btn>
              <input ref={fileRef} type="file" accept="application/json" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = '' }} />
            </div>
            <p className="text-[11px] text-ink-500">A restauração substitui todos os dados atuais e pede confirmação.</p>
          </div>
        </Panel>

        <Panel title="Histórico de conversas IA">
          <div className="p-3 space-y-1.5 max-h-[240px] overflow-y-auto">
            {convs.length === 0 && <div className="text-[11px] text-ink-500">Sem conversas guardadas.</div>}
            {convs.map((c) => (
              <div key={c.id} className="flex items-center gap-2 px-2.5 py-2 bg-ink-850 border border-ink-700 text-xs">
                <span className="truncate flex-1">{c.title}</span>
                <span className="font-mono text-[10px] text-ink-500">{new Date(c.updated_at).toLocaleDateString('pt-PT')}</span>
                <button onClick={async () => { await api.deleteConversation(c.id); setConvs(convs.filter((x) => x.id !== c.id)) }}
                  className="text-ink-500 hover:text-rose cursor-pointer"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-4 flex items-start gap-2 text-[11px] text-ink-500 max-w-[900px]">
        <Info size={13} className="mt-0.5 shrink-0" />
        <span>OMNIVIEW v0.2 · local-first · React + FastAPI + SQLite. Antes de cada migração estrutural é criada uma cópia de segurança em <code className="font-mono text-ink-300">data/backups/</code>. Tudo funciona sem internet, exceto a ligação opcional ao Ollama (que também é local).</span>
      </div>
    </div>
  )
}
