import { useEffect, useState } from 'react'
import { Plus, Trash2, RefreshCw, Check, X, Key, Cpu, Activity, Settings as SettingsIcon } from 'lucide-react'
import { api } from '../lib/api'
import type { AiProviderAccount, AiProviderModel, AiRouting, AiUsageSummary } from '../lib/types'
import { useUI } from '../lib/store'
import { Badge, Btn, Field, Input, PageHeader, Panel, Select } from '../components/ui'

const PROVIDER_LABELS: Record<string, string> = {
  ollama: 'Ollama (local)', openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Google Gemini',
  openrouter: 'OpenRouter', groq: 'Groq', deepseek: 'DeepSeek', mistral: 'Mistral', custom: 'Custom OpenAI-compatible',
}

export default function AiProvidersPage() {
  const notify = useUI((s) => s.notify)
  const [meta, setMeta] = useState<{ vault_available: boolean; providers: { kind: string; label: string; default_base_url: string; needs_key: boolean }[]; function_keys: { key: string; label: string }[] } | null>(null)
  const [accounts, setAccounts] = useState<AiProviderAccount[]>([])
  const [routing, setRouting] = useState<Record<string, AiRouting>>({})
  const [usage, setUsage] = useState<AiUsageSummary | null>(null)
  const [selected, setSelected] = useState<AiProviderAccount | null>(null)
  const [models, setModels] = useState<AiProviderModel[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ kind: 'openai', name: '', base_url: '', api_key: '', enabled: true })

  const load = async () => {
    try {
      const [m, a, r, u] = await Promise.all([api.aiProvidersMeta(), api.aiProviders(), api.aiRouting(), api.aiUsage()])
      setMeta(m); setAccounts(a); setRouting(r); setUsage(u)
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }
  useEffect(() => { load() }, [])

  const add = async () => {
    try {
      await api.createAiProvider({ kind: form.kind, name: form.name || PROVIDER_LABELS[form.kind], base_url: form.base_url, api_key: form.api_key, enabled: form.enabled })
      setShowAdd(false); setForm({ kind: 'openai', name: '', base_url: '', api_key: '', enabled: true })
      notify('Provider adicionado', undefined, 'success'); load()
    } catch (e) { notify('Erro ao adicionar', (e as Error).message, 'error') }
  }

  const remove = async (id: number) => {
    if (!confirm('Remover este provider?')) return
    try { await api.deleteAiProvider(id); notify('Removido', undefined, 'success'); if (selected?.id === id) setSelected(null); load() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const test = async (id: number) => {
    try {
      const r = await api.testAiProvider(id)
      notify(r.ok ? 'Conexão OK' : 'Falha na conexão', r.error || `${r.latency_ms} ms`, r.ok ? 'success' : 'error')
      load()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const loadModels = async (acc: AiProviderAccount, refresh = false) => {
    setSelected(acc); setLoadingModels(true)
    try { setModels(await api.aiProviderModels(acc.id, refresh)) }
    catch (e) { notify('Erro ao listar modelos', (e as Error).message, 'error') }
    finally { setLoadingModels(false) }
  }

  const saveRouting = async (key: string, provider_id: number | null, model_id: string) => {
    try { await api.saveAiRouting(key, { provider_id, model_id }); notify('Routing guardado', undefined, 'success'); load() }
    catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="AI Providers" subtitle="Gestão de fornecedores de IA, modelos e routing por funcionalidade." />

      {!meta?.vault_available && (
        <div className="mb-4 p-3 border border-rose bg-[#2a1116] text-rose text-xs">
          A chave mestra (OMNIVIEW_MASTER_KEY) não está disponível. As operações com credenciais estão bloqueadas.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        {/* Providers list */}
        <Panel title="Providers" action={<button onClick={() => setShowAdd(!showAdd)} className="text-acid text-xs"><Plus size={13} className="inline" /> adicionar</button>}>
          <div className="p-3 space-y-2">
            {showAdd && (
              <div className="p-3 border border-ink-700 bg-ink-950 space-y-2">
                <Field label="Tipo">
                  <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value, base_url: meta?.providers.find(p => p.kind === e.target.value)?.default_base_url || '' })}>
                    {meta?.providers.map(p => <option key={p.kind} value={p.kind}>{p.label}</option>)}
                  </Select>
                </Field>
                <Field label="Nome"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nome da conta" /></Field>
                <Field label="Base URL"><Input value={form.base_url} onChange={(e) => setForm({ ...form, base_url: e.target.value })} placeholder="https://..." /></Field>
                {meta?.providers.find(p => p.kind === form.kind)?.needs_key && (
                  <Field label="API Key"><Input type="password" value={form.api_key} onChange={(e) => setForm({ ...form, api_key: e.target.value })} placeholder="sk-..." /></Field>
                )}
                <div className="flex gap-2">
                  <Btn variant="primary" onClick={add}>Guardar</Btn>
                  <Btn onClick={() => setShowAdd(false)}>Cancelar</Btn>
                </div>
              </div>
            )}
            {accounts.length === 0 && <div className="text-[11px] text-ink-500">Nenhum provider configurado. Ollama (legacy) continua disponível.</div>}
            {accounts.map((a) => (
              <div key={a.id} className={`flex items-center gap-2 px-2.5 py-2 border text-xs cursor-pointer ${selected?.id === a.id ? 'border-acid bg-ink-800' : 'border-ink-700 bg-ink-850'}`}
                onClick={() => loadModels(a)}>
                <Cpu size={13} className={a.last_status === 'connected' ? 'text-acid' : 'text-ink-500'} />
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">{a.name}</div>
                  <div className="font-mono text-[9px] text-ink-500 truncate">{PROVIDER_LABELS[a.kind] || a.kind} · {a.secret_hint || 'sem chave'}</div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${a.last_status === 'connected' ? 'bg-acid' : a.last_status === 'error' ? 'bg-rose' : 'bg-ink-500'}`} />
                <button onClick={(e) => { e.stopPropagation(); test(a.id) }} className="text-ink-400 hover:text-acid"><RefreshCw size={12} /></button>
                <button onClick={(e) => { e.stopPropagation(); remove(a.id) }} className="text-ink-400 hover:text-rose"><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
        </Panel>

        {/* Models */}
        <Panel title={selected ? `Modelos · ${selected.name}` : 'Modelos'} action={selected && <button onClick={() => loadModels(selected, true)} className="text-xs text-acid"><RefreshCw size={12} className="inline" /> atualizar</button>}>
          <div className="p-3 space-y-1.5 max-h-[400px] overflow-y-auto">
            {!selected && <div className="text-[11px] text-ink-500">Selecione um provider para ver modelos.</div>}
            {loadingModels && <div className="text-[11px] text-ink-400">A carregar…</div>}
            {selected && !loadingModels && models.length === 0 && <div className="text-[11px] text-ink-500">Nenhum modelo encontrado.</div>}
            {models.map((m) => (
              <div key={m.id} className="flex items-center gap-2 px-2.5 py-2 bg-ink-850 border border-ink-700 text-xs">
                <span className="truncate flex-1">{m.display_name || m.model_id}</span>
                {m.supports_tools && <Badge color="#4cc9f0">tools</Badge>}
                {m.supports_images && <Badge color="#a78bfa">img</Badge>}
                {m.context_window && <span className="font-mono text-[9px] text-ink-500">{m.context_window}</span>}
                {m.available ? <Check size={11} className="text-acid" /> : <X size={11} className="text-rose" />}
              </div>
            ))}
          </div>
        </Panel>

        {/* Routing */}
        <Panel title="Routing por funcionalidade">
          <div className="p-3 space-y-2 max-h-[400px] overflow-y-auto">
            {meta?.function_keys.map((fk) => {
              const r = routing[fk.key]
              return (
                <div key={fk.key} className="p-2.5 border border-ink-700 bg-ink-850 space-y-1.5">
                  <div className="text-xs font-medium">{fk.label}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={r?.provider_id ?? ''} onChange={(e) => {
                      const pid = e.target.value ? Number(e.target.value) : null
                      saveRouting(fk.key, pid, r?.model_id || '')
                    }}>
                      <option value="">Legacy/Ollama</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </Select>
                    <Select value={r?.model_id || ''} onChange={(e) => saveRouting(fk.key, r?.provider_id ?? null, e.target.value)}>
                      <option value="">(auto)</option>
                      {models.filter(m => !r?.provider_id || m.provider_id === r.provider_id).map(m => <option key={m.id} value={m.model_id}>{m.display_name || m.model_id}</option>)}
                      {accounts.flatMap(a => a.id === r?.provider_id ? [] : [])}
                    </Select>
                  </div>
                  <div className="text-[10px] text-ink-500">
                    fallback: {r?.fallback_provider_name || '—'} · timeout {r?.timeout_seconds}s
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>

      {/* Usage */}
      <Panel title="Uso recente" className="mt-3">
        <div className="p-3">
          {usage && (
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="text-center"><div className="text-lg font-bold">{usage.total_calls}</div><div className="text-[10px] text-ink-500">chamadas</div></div>
              <div className="text-center"><div className="text-lg font-bold">{usage.total_tokens}</div><div className="text-[10px] text-ink-500">tokens</div></div>
              <div className="text-center"><div className="text-lg font-bold">{usage.errors}</div><div className="text-[10px] text-ink-500">erros</div></div>
            </div>
          )}
          <div className="space-y-1.5">
            {usage && Object.entries(usage.by_provider).map(([pid, agg]) => (
              <div key={pid} className="flex items-center gap-2 text-xs px-2.5 py-1.5 bg-ink-850 border border-ink-700">
                <span className="flex-1 truncate">{agg.provider_name}</span>
                <span className="font-mono text-[10px] text-ink-500">{agg.calls} chamadas · {agg.tokens_in + agg.tokens_out} tokens</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  )
}