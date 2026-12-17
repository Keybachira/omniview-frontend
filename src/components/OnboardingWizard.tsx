import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FolderOpen, FolderPlus, Trash2, ScanSearch, Check, ArrowRight, ArrowLeft, Loader2, X, ShieldCheck, GitBranch,
  Layers, AlertTriangle, RefreshCw, LayoutDashboard, FolderKanban,
} from 'lucide-react'
import { api } from '../lib/api'
import { shortPath } from '../lib/local'
import type { LocalProject, ProjectAnalysis, WorkspaceDirectory } from '../lib/types'
import { useUI } from '../lib/store'
import { ANALYSIS_COLOR, ANALYSIS_LABEL, STAGE_LABEL, fmtBytes, progressOf } from '../lib/local'
import { Badge, Btn, Input, Modal, Progress } from './ui'

const STEPS = ['Pasta', 'Analisar', 'Encontrados', 'Selecionar', 'Importar', 'Análises', 'Dashboard']

interface Props {
  open: boolean
  onClose: () => void
}

export default function OnboardingWizard({ open, onClose }: Props) {
  const nav = useNavigate()
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const [step, setStep] = useState(1)
  const [dirs, setDirs] = useState<WorkspaceDirectory[]>([])
  const [manual, setManual] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<LocalProject[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [scanInfo, setScanInfo] = useState<{ scanned: number; dirs: number; errors: string[] } | null>(null)
  const [imported, setImported] = useState<{ local_id: number; project_id?: number; already_imported?: boolean; error?: string }[]>([])
  const [analyses, setAnalyses] = useState<Record<number, ProjectAnalysis | null>>({})
  const [importing, setImporting] = useState(false)

  const loadDirs = async () => {
    try { setDirs(await api.directories()) } catch (e) { setError((e as Error).message) }
  }

  useEffect(() => {
    if (open) {
      setStep(1); setError(null); setManual(''); setFound([]); setSelected(new Set()); setImported([]); setAnalyses({}); setScanInfo(null)
      loadDirs()
    }
  }, [open])

  const pickFolder = async () => {
    if (busy) return
    setBusy(true); setError(null)
    try {
      const res = await api.pickDirectory()
      if (res.path) {
        await api.addDirectory(res.path)
        await loadDirs()
        notify('Pasta conectada', res.path, 'success')
      }
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const addManual = async () => {
    if (!manual.trim() || busy) return
    setBusy(true); setError(null)
    try {
      const d = await api.addDirectory(manual.trim())
      setManual('')
      await loadDirs()
      notify('Pasta conectada', d.path, 'success')
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const removeDir = async (d: WorkspaceDirectory) => {
    setError(null)
    try {
      await api.deleteDirectory(d.id)
      await loadDirs()
      notify('Pasta desconectada', `${d.path} — ficheiros originais não foram alterados.`, 'info')
    } catch (e) { setError((e as Error).message) }
  }

  const scan = async () => {
    if (busy) return
    setBusy(true); setError(null)
    try {
      const res = await api.scanAll()
      const projects = res.projects.filter((p) => !p.ignored)
      setFound(projects)
      setSelected(new Set(projects.filter((p) => !p.imported_project_id && p.exists).map((p) => p.id)))
      setScanInfo({
        scanned: res.results.reduce((s, r) => s + r.scanned, 0),
        dirs: res.results.length,
        errors: res.errors.map((e) => `${e.path}: ${e.error}`),
      })
      setStep(3)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const doImport = async () => {
    if (importing) return
    const ids = found.filter((p) => selected.has(p.id) && !p.imported_project_id).map((p) => p.id)
    if (ids.length === 0) { setError('Selecione pelo menos um projeto para importar.'); return }
    setImporting(true); setError(null)
    try {
      const res = await api.importLocal(ids, true)
      setImported(res.results)
      bumpData()
      setStep(5)
    } catch (e) { setError((e as Error).message) } finally { setImporting(false) }
  }

  const targets = useMemo(() => imported.filter((x) => !x.error && x.project_id), [imported])

  // Step 6: poll staged analyses
  useEffect(() => {
    if (step !== 6 || targets.length === 0) return
    let active = true
    const tick = async () => {
      const next: Record<number, ProjectAnalysis | null> = {}
      await Promise.all(targets.map(async (t) => {
        try {
          const r = await api.localAnalysis(t.local_id)
          if (!r.analysis) {
            const started = await api.analyzeLocal(t.local_id)
            next[t.local_id] = started.analysis
          } else next[t.local_id] = r.analysis
        } catch { next[t.local_id] = null }
      }))
      if (active) setAnalyses((prev) => ({ ...prev, ...next }))
    }
    tick()
    const timer = setInterval(tick, 700)
    return () => { active = false; clearInterval(timer) }
  }, [step, targets])

  const allFinished = targets.length > 0 && targets.every((t) => {
    const a = analyses[t.local_id]
    return a && (a.status === 'done' || a.status === 'error')
  })
  const doneCount = targets.filter((t) => analyses[t.local_id]?.status === 'done').length
  const errorCount = targets.filter((t) => analyses[t.local_id]?.status === 'error').length

  const finish = async (go?: string) => {
    try { await api.completeOnboarding() } catch { /* flag is best-effort */ }
    bumpData()
    onClose()
    if (go) nav(go)
  }

  const toggle = (id: number) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelected(next)
  }
  const nameOf = (localId: number) => found.find((p) => p.id === localId)?.name || `Projeto local #${localId}`

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-[3px] p-4">
      <div className="brutal bg-ink-900 w-full max-w-[920px] max-h-[92vh] flex flex-col anim-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-acid flex items-center justify-center text-ink-950 font-black">O</div>
            <div>
              <div className="text-sm font-bold tracking-[0.16em]">CONNECT WORKSPACE</div>
              <div className="text-[11px] text-ink-400">Ligue as pastas onde os seus projetos já existem. O OMNIVIEW só lê metadados; não altera nem executa nada.</div>
            </div>
          </div>
          <button onClick={() => finish('/')} title="Continuar sem projetos locais" className="text-ink-500 hover:text-ink-100 cursor-pointer"><X size={18} /></button>
        </div>

        <div className="flex items-center gap-0 px-5 py-3 border-b border-ink-700 overflow-x-auto">
          {STEPS.map((label, i) => {
            const n = i + 1
            const state = n < step ? 'done' : n === step ? 'now' : 'todo'
            return (
              <div key={label} className="flex items-center shrink-0">
                <div className={`flex items-center gap-1.5 px-2 py-1 border text-[10px] font-mono uppercase tracking-wider ${
                  state === 'now' ? 'border-acid text-acid bg-ink-850' : state === 'done' ? 'border-ink-600 text-ink-300' : 'border-ink-800 text-ink-600'}`}>
                  <span className={`w-4 h-4 flex items-center justify-center ${state === 'now' ? 'bg-acid text-ink-950' : state === 'done' ? 'bg-ink-700 text-ink-100' : 'bg-ink-850 text-ink-600'}`}>
                    {state === 'done' ? <Check size={10} /> : n}
                  </span>
                  {label}
                </div>
                {i < STEPS.length - 1 && <div className={`w-4 h-px ${n < step ? 'bg-ink-500' : 'bg-ink-800'}`} />}
              </div>
            )
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 min-h-[300px]">
          {error && (
            <div className="mb-3 p-2.5 border border-[#5b2530] bg-[#2a1116] text-rose text-xs flex items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span className="flex-1">{error}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <div className="text-base font-semibold mb-1">1. Escolha as pastas de trabalho</div>
                <p className="text-xs text-ink-400 leading-relaxed">Selecione uma pasta principal que contenha vários projetos (ex.: <span className="font-mono text-ink-300">D:\Projects</span>) ou pastas de projetos individuais. Pode adicionar várias e remover depois.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={pickFolder} disabled={busy}>
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <FolderOpen size={14} />} Escolher pasta no computador
                </Btn>
                <div className="flex gap-1.5 flex-1 min-w-[280px]">
                  <Input value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addManual()}
                    placeholder="Ou escreva o caminho absoluto: D:\Projects" className="font-mono text-xs" />
                  <Btn onClick={addManual} disabled={busy || !manual.trim()}><FolderPlus size={13} /> Adicionar</Btn>
                </div>
              </div>
              <div className="text-[11px] text-ink-500">O botão abre o seletor nativo do Windows no seu computador. O caminho escrito é validado no disco; nada é simulado.</div>
              {dirs.length === 0 ? (
                <div className="border border-dashed border-ink-700 p-6 text-center text-xs text-ink-500">Ainda não há pastas conectadas.</div>
              ) : (
                <div className="space-y-2">
                  {dirs.map((d) => (
                    <div key={d.id} className="flex items-center gap-3 bg-ink-850 border border-ink-700 px-3 py-2.5">
                      <FolderOpen size={15} className="text-acid shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs text-ink-100 truncate" title={d.path}>{d.path}</div>
                        <div className="text-[10px] text-ink-500 mt-0.5">
                          {d.project_count} projeto(s) descoberto(s) · {d.imported_count} importado(s)
                          {d.watching ? ' · monitorização ligada' : ''}{d.last_scan_at ? ` · última análise ${d.last_scan_at.slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <button onClick={() => removeDir(d)} title="Remover pasta conectada" className="text-ink-500 hover:text-rose cursor-pointer"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end pt-1">
                <Btn variant="primary" onClick={() => { setError(null); setStep(2) }} disabled={dirs.length === 0}>Continuar <ArrowRight size={13} /></Btn>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="text-base font-semibold">2. Analisar diretórios</div>
              <p className="text-xs text-ink-400 leading-relaxed">O scanner percorre as pastas autorizadas e procura projetos por <span className="font-mono text-ink-300">package.json, pyproject.toml, requirements.txt, composer.json, Cargo.toml, go.mod, pom.xml, build.gradle, .sln, .csproj, *.uproject, README.md e .git</span>. Ignora <span className="font-mono">node_modules, vendor, dist, build</span>, caches e ficheiros sensíveis.</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {dirs.map((d) => (
                  <div key={d.id} className="bg-ink-850 border border-ink-700 p-2.5">
                    <div className="font-mono text-[11px] text-ink-100 truncate" title={d.path}>{shortPath(d.path, 40)}</div>
                    <div className="text-[10px] text-ink-500 mt-1">{d.project_count} projeto(s) em cache · {d.enabled ? 'monitorizada' : 'monitorização desligada'}</div>
                  </div>
                ))}
              </div>
              <div className="bg-ink-950 border border-ink-700 p-3 text-[11px] text-ink-400 flex gap-2">
                <ShieldCheck size={14} className="text-acid shrink-0 mt-0.5" />
                <span>A descoberta é apenas de leitura. Não copia ficheiros, não altera pastas e não executa scripts, builds ou instalações.</span>
              </div>
              <div className="flex justify-between pt-1">
                <Btn variant="ghost" onClick={() => setStep(1)}><ArrowLeft size={13} /> Voltar</Btn>
                <Btn variant="primary" onClick={scan} disabled={busy || dirs.length === 0}>
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <ScanSearch size={13} />} {busy ? 'A analisar pastas…' : 'Analisar diretórios'}
                </Btn>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-semibold">3. Projetos encontrados</div>
                  <p className="text-xs text-ink-400 mt-1">
                    {found.length} projeto(s) em {scanInfo?.dirs ?? dirs.length} pasta(s) analisada(s) ({scanInfo?.scanned ?? 0} subpastas percorridas).
                    Monorepos são mostrados como um projeto com módulos; pastas de agrupamento sem manifesto não são tratadas como projetos.
                  </p>
                </div>
                <Btn onClick={scan} disabled={busy}><RefreshCw size={12} /> Reanalisar</Btn>
              </div>
              {scanInfo?.errors.length ? <div className="text-[11px] text-amber border border-amber/40 bg-[#221a0a] p-2">Algumas pastas não puderam ser lidas: {scanInfo.errors.join(' · ')}</div> : null}
              <ProjectPickList projects={found} selected={null} onToggle={() => {}} />
              <div className="flex justify-between pt-1">
                <Btn variant="ghost" onClick={() => setStep(1)}><ArrowLeft size={13} /> Pastas</Btn>
                <div className="flex gap-2">
                  <Btn variant="ghost" onClick={() => finish('/')}>Saltar por agora</Btn>
                  <Btn variant="primary" onClick={() => { setError(null); setStep(4) }} disabled={found.length === 0}>Selecionar projetos <ArrowRight size={13} /></Btn>
                </div>
              </div>
              {found.length === 0 && <div className="text-[11px] text-ink-500">Nenhum projeto reconhecido. Pode voltar e adicionar outra pasta, ou continuar sem projetos locais.</div>}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <div className="text-base font-semibold">4. Selecione os projetos a importar</div>
                <p className="text-xs text-ink-400 mt-1">O OMNIVIEW guarda apenas referências aos diretórios originais. Os ficheiros não são copiados nem movidos. Projetos já importados aparecem assinalados.</p>
              </div>
              <div className="flex items-center gap-2">
                <Btn onClick={() => setSelected(new Set(found.filter((p) => !p.imported_project_id && p.exists).map((p) => p.id)))}>Selecionar todos</Btn>
                <Btn variant="ghost" onClick={() => setSelected(new Set())}>Limpar seleção</Btn>
                <span className="ml-auto font-mono text-[10px] text-ink-500">{selected.size} selecionado(s) · {found.filter((p) => p.imported_project_id).length} já importado(s)</span>
              </div>
              <ProjectPickList projects={found} selected={selected} onToggle={toggle} />
              <div className="flex justify-between pt-1">
                <Btn variant="ghost" onClick={() => setStep(3)}><ArrowLeft size={13} /> Voltar</Btn>
                <Btn variant="primary" onClick={doImport} disabled={importing || selected.size === 0}>
                  {importing ? <Loader2 size={13} className="animate-spin" /> : <FolderKanban size={13} />} {importing ? 'A importar…' : `Importar ${selected.size} projeto(s)`}
                </Btn>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="text-base font-semibold">5. Referências importadas</div>
              <p className="text-xs text-ink-400">Cada projeto importado recebeu um registo de gestão e um canvas na pasta original. As análises iniciais foram colocadas em fila.</p>
              <div className="space-y-2">
                {imported.map((r) => (
                  <div key={r.local_id} className="flex items-center gap-3 bg-ink-850 border border-ink-700 px-3 py-2">
                    {r.error ? <AlertTriangle size={14} className="text-rose shrink-0" /> : <Check size={14} className="text-acid shrink-0" />}
                    <span className="text-xs text-ink-100 flex-1 truncate">{nameOf(r.local_id)}</span>
                    <span className={`text-[11px] ${r.error ? 'text-rose' : 'text-ink-400'}`}>
                      {r.error || (r.already_imported ? `Já importado (projeto #${r.project_id})` : `Importado · projeto #${r.project_id}`)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between pt-1">
                <Btn variant="ghost" onClick={() => setStep(4)}><ArrowLeft size={13} /> Voltar</Btn>
                <Btn variant="primary" onClick={() => setStep(6)} disabled={targets.length === 0}>Gerar análises iniciais <ArrowRight size={13} /></Btn>
              </div>
              {targets.length === 0 && <div className="text-[11px] text-amber">Nenhum projeto novo foi importado. Volte e selecione outro projeto ou continue sem projetos locais.</div>}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <div>
                <div className="text-base font-semibold">6. Análises iniciais</div>
                <p className="text-xs text-ink-400 mt-1">A análise é feita por etapas: estrutura → stack → documentação e scripts → testes e build → Git → riscos e sugestões. Nenhum comando dos projetos é executado.</p>
              </div>
              <div className="space-y-2">
                {targets.map((t) => {
                  const a = analyses[t.local_id]
                  const status = a?.status || 'running'
                  const pct = progressOf(a)
                  return (
                    <div key={t.local_id} className="bg-ink-850 border border-ink-700 p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs text-ink-100 flex-1 truncate">{nameOf(t.local_id)}</span>
                        <Badge color={ANALYSIS_COLOR[status] || '#7b869a'}>{ANALYSIS_LABEL[status] || status}</Badge>
                        <span className="font-mono text-[10px] text-ink-400 w-[36px] text-right">{pct}%</span>
                      </div>
                      <Progress value={pct} color={ANALYSIS_COLOR[status] || '#7b869a'} height={4} />
                      <div className="text-[10px] text-ink-500 mt-1.5">{a?.error ? `Erro: ${a.error}` : STAGE_LABEL[a?.stage || 'structure'] || a?.stage || 'Em fila…'}</div>
                    </div>
                  )
                })}
                {targets.length === 0 && <div className="text-xs text-ink-500">Sem projetos para analisar.</div>}
              </div>
              <div className="flex justify-between pt-1">
                <Btn variant="ghost" onClick={() => setStep(5)}><ArrowLeft size={13} /> Voltar</Btn>
                <Btn variant="primary" onClick={() => setStep(7)} disabled={!allFinished && targets.length > 0}>
                  {!allFinished && targets.length > 0 ? <><Loader2 size={13} className="animate-spin" /> A analisar…</> : <>Continuar <ArrowRight size={13} /></>}
                </Btn>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div className="text-base font-semibold">7. Tudo pronto</div>
              <p className="text-xs text-ink-400">O OMNIVIEW já conhece os seus projetos locais. O dashboard junta a dimensão de gestão (tarefas, prazos) com a dimensão de código (estrutura, stack, Git, problemas).</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="brutal bg-ink-850 p-4"><div className="mono-label">Pastas conectadas</div><div className="text-2xl font-semibold text-acid mt-1">{dirs.length}</div></div>
                <div className="brutal bg-ink-850 p-4"><div className="mono-label">Projetos importados</div><div className="text-2xl font-semibold text-cyan mt-1">{imported.filter((x) => x.project_id).length}</div></div>
                <div className="brutal bg-ink-850 p-4"><div className="mono-label">Análises concluídas</div><div className="text-2xl font-semibold text-ink-100 mt-1">{doneCount}{errorCount > 0 && <span className="text-rose text-sm"> · {errorCount} erro(s)</span>}</div></div>
              </div>
              <div className="bg-ink-950 border border-ink-700 p-3 text-[11px] text-ink-400 flex gap-2">
                <ShieldCheck size={14} className="text-acid shrink-0 mt-0.5" />
                <span>Pode ligar ou desligar a monitorização de cada pasta, reanalisar projetos e remover associações em <b>Local Projects</b>. Os ficheiros originais nunca são alterados por estas ações.</span>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Btn onClick={() => finish('/local')}><FolderKanban size={13} /> Abrir Local Projects</Btn>
                <Btn variant="primary" onClick={() => finish('/')}><LayoutDashboard size={13} /> Abrir My Workspace</Btn>
              </div>
            </div>
          )}
        </div>

        {step < 7 && (
          <div className="px-5 py-3 border-t border-ink-700 flex items-center justify-between text-[11px] text-ink-500">
            <button onClick={() => finish('/')} className="hover:text-ink-200 cursor-pointer underline-offset-2 hover:underline">Continuar sem projetos locais</button>
            <span className="font-mono">Passo {step} de 7 · ligação local segura</span>
          </div>
        )}
      </div>
    </div>
  )
}

function ProjectPickList({ projects, selected, onToggle }: {
  projects: LocalProject[]
  selected: Set<number> | null
  onToggle: (id: number) => void
}) {
  if (projects.length === 0) return <div className="border border-dashed border-ink-700 p-6 text-center text-xs text-ink-500">Nenhum projeto encontrado nas pastas conectadas.</div>
  return (
    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
      {projects.map((p) => {
        const imported = !!p.imported_project_id
        const pickable = !imported && p.exists
        const isSel = selected?.has(p.id) || false
        return (
          <label key={p.id} className={`flex items-start gap-3 border p-3 transition-colors ${isSel ? 'border-acid/60 bg-ink-850' : 'border-ink-700 bg-ink-850/60'} ${selected && pickable ? 'cursor-pointer hover:border-ink-500' : ''}`}>
            {selected && (
              <input type="checkbox" checked={isSel} disabled={!pickable} onChange={() => pickable && onToggle(p.id)} className="mt-1 accent-[#d4ff3f]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-ink-100">{p.name}</span>
                {p.app_type && <Badge color="#4cc9f0">{p.app_type}</Badge>}
                {p.is_monorepo && <Badge color="#a78bfa"><Layers size={9} /> Monorepo · {p.modules.length} módulo(s)</Badge>}
                {imported && <Badge color="#d4ff3f"><Check size={9} /> Já importado</Badge>}
                {!p.exists && <Badge color="#fb7185">Pasta ausente</Badge>}
                {p.git_present && <Badge color="#a8b2c4"><GitBranch size={9} /> {p.git_branch || 'git'}</Badge>}
              </div>
              <div className="font-mono text-[10px] text-ink-500 mt-1 truncate" title={p.path}>{p.path}</div>
              <div className="flex flex-wrap gap-1 mt-2">
                {p.languages.slice(0, 4).map((l) => <Badge key={l} color="#7b869a">{l}</Badge>)}
                {p.frameworks.slice(0, 5).map((f) => <Badge key={f} color="#d4ff3f">{f}</Badge>)}
                <span className="font-mono text-[10px] text-ink-600 ml-1">{p.file_count} ficheiro(s) · {fmtBytes(0)}</span>
              </div>
            </div>
          </label>
        )
      })}
    </div>
  )
}
