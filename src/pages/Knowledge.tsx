import { useEffect, useRef, useState } from 'react'
import { BookOpen, Plus, Search, Trash2, Link as LinkIcon, Lightbulb, FileText, Save, Upload, Database, RefreshCw, Paperclip, Download, Sparkles, AlertTriangle } from 'lucide-react'
import { api, fmtDate } from '../lib/api'
import type { Attachment, KnowledgeSearch, KnowledgeStatus, Note, Project } from '../lib/types'
import { useUI } from '../lib/store'
import { Badge, Btn, Empty, Field, Input, PageHeader, Panel, Select, Textarea } from '../components/ui'

const KIND_META: Record<string, { label: string; color: string; icon: typeof BookOpen }> = {
  note: { label: 'Nota', color: '#a8b2c4', icon: BookOpen },
  idea: { label: 'Ideia', color: '#fbbf24', icon: Lightbulb },
  link: { label: 'Link', color: '#4cc9f0', icon: LinkIcon },
  doc: { label: 'Documento', color: '#d4ff3f', icon: FileText },
}

const empty = { title: '', content: '', kind: 'note', project_id: '', url: '', tags: '' }

export default function Knowledge() {
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('')
  const [selected, setSelected] = useState<Note | null>(null)
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<KnowledgeStatus | null>(null)
  const [search, setSearch] = useState<KnowledgeSearch | null>(null)
  const [searching, setSearching] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [reindexing, setReindexing] = useState(false)
  const [uploadProject, setUploadProject] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const load = () => api.notes('').then(setNotes).catch((e) => notify('Erro', e.message, 'error'))
  const loadStatus = () => api.knowledgeStatus().then(setStatus).catch(() => {})
  useEffect(() => { load(); loadStatus(); api.projects().then(setProjects).catch(() => {}) }, [])

  // Semantic/keyword search from the backend when there is a query
  useEffect(() => {
    if (!q.trim()) { setSearch(null); return }
    setSearching(true)
    const t = setTimeout(() => {
      api.knowledgeSearch(q.trim()).then(setSearch).catch(() => setSearch(null)).finally(() => setSearching(false))
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  const loadFiles = () => api.files().then(setFiles).catch(() => {})

  const shown = (notes || []).filter((n) => !kind || n.kind === kind)
  const noteForId = (id: number) => (notes || []).find((n) => n.id === id)
  const searchHits = (search?.results || []).filter((r) => !kind || r.kind === kind)

  const select = (n: Note) => {
    setSelected(n); setError(null); loadFiles()
    setForm({ title: n.title, content: n.content, kind: n.kind, project_id: n.project_id ? String(n.project_id) : '', url: n.url, tags: n.tags.join(', ') })
  }
  const newNote = () => { setSelected(null); setError(null); setForm(empty) }

  const save = async () => {
    if (!form.title.trim()) { setError('O título é obrigatório.'); return }
    setBusy(true); setError(null)
    const payload = {
      title: form.title.trim(), content: form.content, kind: form.kind as Note['kind'],
      project_id: form.project_id ? Number(form.project_id) : null, url: form.url.trim(),
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
    }
    try {
      const saved = selected ? await api.updateNote(selected.id, payload) : await api.createNote(payload)
      notify(selected ? 'Nota atualizada' : 'Nota criada', `${saved.title} — indexação atualizada em segundo plano.`, 'success')
      setSelected(saved); load(); bumpData()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const remove = async (n: Note) => {
    if (!confirm(`Apagar "${n.title}"? Os anexos e embeddings associados também são removidos.`)) return
    try {
      await api.deleteNote(n.id)
      if (selected?.id === n.id) newNote()
      notify('Nota apagada', n.title, 'info'); load(); loadStatus(); bumpData()
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const onUpload = async (file: File | null) => {
    if (!file) return
    setUploading(true); setError(null)
    try {
      const res = await api.uploadFile(file, uploadProject ? Number(uploadProject) : null)
      const idx = res.indexed
      const detail = idx.error
        ? `Texto extraído. Indexação semântica falhou: ${idx.error}`
        : idx.embedded ? `Texto extraído · ${idx.chunks} bloco(s) indexado(s) com embeddings` : idx.chunks ? `Texto extraído · ${idx.chunks} bloco(s) guardado(s) (sem embeddings)` : 'Sem texto extraível'
      notify(`Ficheiro importado: ${file.name}`, detail, res.text_extracted ? 'success' : 'info')
      await load(); loadStatus(); loadFiles(); setSelected(res.note)
      setForm({ title: res.note.title, content: res.note.content, kind: res.note.kind, project_id: res.note.project_id ? String(res.note.project_id) : '', url: res.note.url, tags: res.note.tags.join(', ') })
      bumpData()
    } catch (e) { setError((e as Error).message) } finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  const reindex = async () => {
    setReindexing(true)
    try {
      const r = await api.reindexKnowledge()
      notify('Base reindexada', `${r.notes} nota(s), ${r.chunks} bloco(s), ${r.embedded} embedding(s)${r.error ? ` · ${r.error}` : ''}`, r.error && !r.embedded ? 'warning' : 'success')
      loadStatus(); load()
    } catch (e) { notify('Erro', (e as Error).message, 'error') } finally { setReindexing(false) }
  }

  const selectedFiles = files.filter((f) => f.note_id === selected?.id)

  return (
    <div className="h-full flex flex-col p-6 min-h-0">
      <PageHeader title="Knowledge" subtitle="Notas, documentos, PDFs e imagens. Pesquisa semântica local com citações de fonte na IA.">
        <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,.gif" className="hidden"
          onChange={(e) => onUpload(e.target.files?.[0] || null)} />
        <Btn onClick={() => fileRef.current?.click()} disabled={uploading}><Upload size={13} /> {uploading ? 'A importar…' : 'Importar ficheiro'}</Btn>
        <Btn variant="primary" onClick={newNote}><Plus size={13} /> Nova nota</Btn>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px]">
        <div className="flex items-center gap-1.5 border border-ink-700 bg-ink-900 px-2 py-1.5">
          <Database size={12} className={status?.semantic_ready ? 'text-acid' : 'text-amber'} />
          {status ? (
            <span className="text-ink-300">
              {status.semantic_ready
                ? <>Pesquisa semântica ativa · <span className="font-mono text-acid">{status.embed_model}</span> · {status.embedded_chunks}/{status.chunks} blocos indexados</>
                : <>Pesquisa semântica inativa · {status.chunks} bloco(s), {status.embedded_chunks} com embeddings · {status.embed_model ? `modelo ${status.embed_model}` : 'sem modelo de embeddings'}</>}
            </span>
          ) : <span className="text-ink-400">A verificar índice…</span>}
        </div>
        <Btn onClick={reindex} disabled={reindexing} title="Recalcular blocos e embeddings de todas as notas"><RefreshCw size={12} className={reindexing ? 'animate-spin' : ''} /> {reindexing ? 'A indexar…' : 'Reindexar'}</Btn>
        <div className="flex items-center gap-1.5 ml-auto">
          <span className="mono-label">Projeto do upload</span>
          <Select value={uploadProject} onChange={(e) => setUploadProject(e.target.value)} className="w-[170px] py-1 text-[11px]">
            <option value="">Sem projeto</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-3">
        <div className="flex flex-col min-h-0 gap-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisa semântica…" className="pl-8" />
            </div>
            <Select value={kind} onChange={(e) => setKind(e.target.value)} className="w-[120px]">
              <option value="">Todos</option>
              {Object.entries(KIND_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </Select>
          </div>

          {q.trim() ? (
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              <div className="flex items-center gap-1.5 text-[10.5px] text-ink-500 px-1">
                <Sparkles size={11} className={search?.mode === 'semantic' ? 'text-acid' : 'text-amber'} />
                {searching ? 'A pesquisar…' : search?.mode === 'semantic' ? 'Resultados por semelhança semântica' : 'Resultados por palavras-chave (fallback)'}
              </div>
              {search?.note && <div className="text-[10.5px] text-amber flex items-start gap-1 px-1"><AlertTriangle size={11} className="mt-0.5 shrink-0" /> {search.note}</div>}
              {!searching && searchHits.length === 0 && <Panel><Empty title="Sem resultados" hint="Tente outros termos ou reindexe a base de conhecimento." icon={<Search size={24} />} /></Panel>}
              {searchHits.map((r) => {
                const meta = KIND_META[r.kind] || KIND_META.note
                const Icon = meta.icon
                const note = noteForId(r.note_id)
                return (
                  <button key={r.note_id} onClick={() => { const n = noteForId(r.note_id); if (n) select(n) }}
                    className={`w-full text-left p-3 border transition-colors cursor-pointer ${selected?.id === r.note_id ? 'bg-ink-800 border-acid' : 'bg-ink-900 border-ink-700 hover:border-ink-500'}`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge color={meta.color}><Icon size={9} /> {meta.label}</Badge>
                      <span className="font-mono text-[9px] text-ink-400">
                        {r.method === 'semantic' ? `sem ${Math.round((r.score || 0) * 100)}%` : `palavras ${Math.round((r.score || 0) * 100)}%`}
                      </span>
                    </div>
                    <div className="text-[13px] text-ink-100 font-medium truncate">{r.title}</div>
                    <div className="text-[11px] text-ink-400 line-clamp-3 mt-1">{r.snippet || '—'}</div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {!notes && <div className="text-xs text-ink-400 p-2">A carregar…</div>}
              {notes && shown.length === 0 && <Panel><Empty title="Sem notas" hint="Crie notas, ideias ou importe PDFs e documentos para começar." icon={<BookOpen size={24} />} /></Panel>}
              {shown.map((n) => {
                const meta = KIND_META[n.kind] || KIND_META.note
                const Icon = meta.icon
                const attachment = files.find((f) => f.note_id === n.id)
                return (
                  <button key={n.id} onClick={() => select(n)}
                    className={`w-full text-left p-3 border transition-colors cursor-pointer ${selected?.id === n.id ? 'bg-ink-800 border-acid' : 'bg-ink-900 border-ink-700 hover:border-ink-500'}`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge color={meta.color}><Icon size={9} /> {meta.label}</Badge>
                      <span className="font-mono text-[9px] text-ink-500">{fmtDate(n.updated_at)}</span>
                    </div>
                    <div className="text-[13px] text-ink-100 font-medium truncate flex items-center gap-1.5">{n.title}{attachment && <Paperclip size={11} className="text-ink-500 shrink-0" />}</div>
                    <div className="text-[11px] text-ink-400 line-clamp-2 mt-1">{n.content || n.url || '—'}</div>
                    {n.tags.length > 0 && <div className="flex gap-1 mt-2 flex-wrap">{n.tags.map((t) => <span key={t} className="font-mono text-[9px] text-ink-500">#{t}</span>)}</div>}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <Panel title={selected ? 'Editar nota' : 'Nova nota'} className="flex flex-col min-h-0"
          action={selected && <button onClick={() => remove(selected)} title="Apagar nota" className="text-ink-500 hover:text-rose cursor-pointer"><Trash2 size={14} /></button>}>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {selectedFiles.length > 0 && (
              <div className="border border-ink-700 bg-ink-850 p-3 space-y-2">
                <div className="mono-label flex items-center gap-1"><Paperclip size={11} /> Anexos</div>
                {selectedFiles.map((f) => (
                  <div key={f.id} className="space-y-1.5">
                    {f.mime.startsWith('image/') && (
                      <img src={`/api/knowledge/files/${f.id}/download`} alt={f.filename} className="max-h-48 border border-ink-700 object-contain bg-ink-950" />
                    )}
                    <a href={`/api/knowledge/files/${f.id}/download`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 text-[12px] text-cyan hover:underline">
                      <Download size={12} /> {f.filename} <span className="font-mono text-[10px] text-ink-500">({Math.max(1, Math.round(f.size / 1024))} KB)</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Título *"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Título da nota" /></Field>
              <Field label="Tipo"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {Object.entries(KIND_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
              </Select></Field>
              <Field label="Projeto associado"><Select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                <option value="">Nenhum</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select></Field>
              <Field label="Link (opcional)"><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" /></Field>
              <Field label="Tags" hint="Separe por vírgulas"><Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="estratégia, q1" /></Field>
            </div>
            <Field label="Conteúdo">
              <Textarea rows={12} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Escreva notas, ideias, decisões, referências…" />
            </Field>
            {error && <div className="text-xs text-rose border border-[#5b2530] bg-[#2a1116] p-2">{error}</div>}
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={newNote}>Limpar</Btn>
              <Btn variant="primary" onClick={save} disabled={busy}><Save size={13} /> {busy ? 'A guardar…' : 'Guardar nota'}</Btn>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
