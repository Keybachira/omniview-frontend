import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ReactFlow, ReactFlowProvider, Background, MiniMap, applyEdgeChanges as applyEdgeChangesLocal,
  applyNodeChanges as applyNodeChangesLocal, type Connection, type Edge, type NodeTypes, type OnConnect,
  type OnEdgesChange, type OnNodesChange, type OnSelectionChangeParams, useReactFlow, useViewport,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'
import {
  StickyNote, Heading1, Type, Square, FolderKanban, ListChecks, BarChart3, ZoomIn, ZoomOut, Maximize, Undo2, Redo2,
  Grid3X3, Check, Loader2, AlertTriangle, Sparkles, X, Plus, Layers, Rocket, LayoutTemplate, Image as ImageIcon,
  FileDown, FileJson, Upload, Group as GroupIcon, Ungroup,
} from 'lucide-react'
import { api, uid } from '../lib/api'
import { TEMPLATES } from '../components/canvas/templates'
import { useUI } from '../lib/store'
import type { Board, BoardData, CanvasEdge, CanvasNode, CanvasPlan, Project, Task } from '../lib/types'
import OVNode, { CanvasCtx, type CanvasActions, type OVFlowNode } from '../components/canvas/CanvasNodes'
import { Btn, Field, Input, Modal, Select } from '../components/ui'

const NODE_TYPES = {
  sticky: OVNode, heading: OVNode, text: OVNode, shape: OVNode, project: OVNode, task: OVNode, chart: OVNode, group: OVNode,
} as unknown as NodeTypes

const CHART_OPTIONS = [
  { metric: 'weekly_completed', title: 'Tarefas concluídas por semana' },
  { metric: 'cumulative_completed', title: 'Tarefas concluídas (acumulado)' },
  { metric: 'task_status', title: 'Tarefas por estado' },
  { metric: 'task_priority', title: 'Distribuição de prioridades' },
  { metric: 'project_progress', title: 'Progresso por projeto' },
  { metric: 'tasks_by_project', title: 'Tarefas por projeto' },
  { metric: 'project_status', title: 'Projetos por estado' },
  { metric: 'workload', title: 'Carga por responsável' },
  { metric: 'project_health', title: 'Progresso real vs planeado' },
]

type RFEdge = Edge
interface Snap { nodes: OVFlowNode[]; edges: RFEdge[] }

const toRFNode = (n: CanvasNode): OVFlowNode => ({
  id: n.id, type: n.type, position: { x: n.x, y: n.y }, width: n.width, height: n.height, data: { ...n.data },
})
const toRFEdge = (e: CanvasEdge): RFEdge => ({
  id: e.id, source: e.source, target: e.target, label: e.label || undefined, data: e.data || {},
})
const fromRFNode = (n: OVFlowNode, boardId: number): CanvasNode => ({
  id: n.id, board_id: boardId, type: n.type || 'sticky', x: n.position.x, y: n.position.y,
  width: n.width ?? (typeof n.style?.width === 'number' ? n.style.width : 240),
  height: n.height ?? (typeof n.style?.height === 'number' ? n.style.height : 140),
  data: n.data as CanvasNode['data'], z: 1,
})
const fromRFEdge = (e: RFEdge, boardId: number): CanvasEdge => ({
  id: e.id, board_id: boardId, source: e.source, target: e.target,
  label: typeof e.label === 'string' ? e.label : '', data: (e.data as Record<string, unknown>) || {},
})
const cloneSnap = (s: Snap): Snap => ({
  nodes: s.nodes.map((n) => ({ ...n, position: { ...n.position }, data: { ...n.data }, selected: false, className: undefined })),
  edges: s.edges.map((e) => ({ ...e, selected: false })),
})

function CanvasInner({ data, projects, onBoardChanged, onImported }: { data: BoardData; projects: Project[]; onBoardChanged: () => void; onImported: (boardId: number) => void }) {
  const board = data.board
  const boardId = board.id
  const notify = useUI((s) => s.notify)
  const bumpData = useUI((s) => s.bumpData)
  const setSelectedNode = useUI((s) => s.setSelectedNode)
  const setNodeUpdater = useUI((s) => s.setNodeUpdater)
  const rf = useReactFlow()
  const { zoom, x: vx, y: vy } = useViewport()

  const [nodes, setNodes] = useState<OVFlowNode[]>(() => data.nodes.map(toRFNode))
  const [edges, setEdges] = useState<RFEdge[]>(() => data.edges.map(toRFEdge))
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [snap, setSnap] = useState(true)
  const [histVer, setHistVer] = useState(0)
  const [menu, setMenu] = useState<string | null>(null)
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [plan, setPlan] = useState<CanvasPlan | null>(null)
  const [cmd, setCmd] = useState('')
  const [cmdProject, setCmdProject] = useState<string>(board.project_id ? String(board.project_id) : '')
  const [planning, setPlanning] = useState(false)
  const [applying, setApplying] = useState(false)
  const [cmdMsg, setCmdMsg] = useState<{ kind: 'error' | 'unknown'; text: string } | null>(null)
  const [guides, setGuides] = useState<{ vx: number | null; hy: number | null }>({ vx: null, hy: null })
  const [selCount, setSelCount] = useState(0)
  const [selHasGroup, setSelHasGroup] = useState(false)
  const [exporting, setExporting] = useState<string | null>(null)

  const stateRef = useRef<Snap>({ nodes, edges })
  stateRef.current = { nodes, edges }
  const history = useRef<{ undo: Snap[]; redo: Snap[] }>({ undo: [], redo: [] })
  const lastPush = useRef(0)
  const resizing = useRef(false)
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const selIds = useRef<string[]>([])
  const wrapperRef = useRef<HTMLDivElement>(null)
  const groupDeltaRef = useRef<{ id: string; last: { x: number; y: number } } | null>(null)
  const pendingSnapRef = useRef<{ id: string; x: number; y: number } | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  const flashSaved = useCallback(() => {
    setSaveState('saved')
    setSavedAt(new Date())
  }, [])

  const pushHistory = useCallback(() => {
    const h = history.current
    h.undo.push(cloneSnap(stateRef.current))
    if (h.undo.length > 60) h.undo.shift()
    h.redo = []
    lastPush.current = Date.now()
    setHistVer((v) => v + 1)
  }, [])

  const persistAll = useCallback(async (nds: OVFlowNode[], eds: RFEdge[]) => {
    setSaveState('saving')
    try {
      await api.syncBoard(boardId, nds.map((n) => fromRFNode(n, boardId)), eds.map((e) => fromRFEdge(e, boardId)))
      flashSaved()
    } catch {
      setSaveState('error')
    }
  }, [boardId, flashSaved])

  const saveNodeSoon = useCallback((node: OVFlowNode) => {
    setSaveState('saving')
    clearTimeout(saveTimers.current[node.id])
    saveTimers.current[node.id] = setTimeout(async () => {
      try {
        await api.saveNode(boardId, fromRFNode(node, boardId))
        flashSaved()
      } catch {
        setSaveState('error')
      }
    }, 350)
  }, [boardId, flashSaved])

  const saveNodeNow = useCallback(async (node: OVFlowNode) => {
    clearTimeout(saveTimers.current[node.id])
    setSaveState('saving')
    try {
      await api.saveNode(boardId, fromRFNode(node, boardId))
      flashSaved()
    } catch {
      setSaveState('error')
    }
  }, [boardId, flashSaved])

  const undo = useCallback(() => {
    const h = history.current
    const prev = h.undo.pop()
    if (!prev) return
    h.redo.push(cloneSnap(stateRef.current))
    setNodes(prev.nodes); setEdges(prev.edges)
    setSelectedNode(null)
    setHistVer((v) => v + 1)
    persistAll(prev.nodes, prev.edges)
  }, [persistAll, setSelectedNode])

  const redo = useCallback(() => {
    const h = history.current
    const next = h.redo.pop()
    if (!next) return
    h.undo.push(cloneSnap(stateRef.current))
    setNodes(next.nodes); setEdges(next.edges)
    setSelectedNode(null)
    setHistVer((v) => v + 1)
    persistAll(next.nodes, next.edges)
  }, [persistAll, setSelectedNode])

  // --- Apply edits from the properties panel ---
  const applyNodePatch = useCallback((id: string, patch: Partial<CanvasNode>) => {
    const cur = stateRef.current.nodes.find((n) => n.id === id)
    if (!cur) return
    if (Date.now() - lastPush.current > 800) pushHistory()
    const merged: OVFlowNode = {
      ...cur,
      position: { x: patch.x ?? cur.position.x, y: patch.y ?? cur.position.y },
      width: patch.width ?? cur.width,
      height: patch.height ?? cur.height,
      data: patch.data ? { ...cur.data, ...patch.data } : cur.data,
    }
    setNodes((nds) => nds.map((n) => (n.id === id ? merged : n)))
    const sel = useUI.getState().selectedNode
    if (sel && sel.id === id) {
      const updated = fromRFNode(merged, boardId)
      setSelectedNode({ ...sel, ...updated })
    }
    saveNodeSoon(merged)
  }, [boardId, pushHistory, saveNodeSoon, setSelectedNode])

  useEffect(() => {
    setNodeUpdater(applyNodePatch)
    return () => { setNodeUpdater(null); setSelectedNode(null) }
  }, [applyNodePatch, setNodeUpdater, setSelectedNode])

  // --- React Flow change handlers (persist deletes) ---
  const handleNodesChange: OnNodesChange<OVFlowNode> = useCallback((changes) => {
    const removed = changes.filter((c) => c.type === 'remove').map((c) => c.id)
    setNodes((nds) => {
      // applyNodeChanges is imported lazily below to keep handler stable
      return applyNodeChangesLocal(changes, nds)
    })
    if (removed.length) {
      pushHistory()
      setSaveState('saving')
      const live = stateRef.current.edges.filter((e) => removed.includes(e.source) || removed.includes(e.target))
      Promise.all([
        ...removed.map((id) => api.deleteNode(boardId, id)),
        ...live.map((e) => api.deleteEdge(boardId, e.id)),
      ]).then(() => { flashSaved(); bumpData() }).catch(() => setSaveState('error'))
      setSelectedNode(null)
    }
  }, [boardId, bumpData, flashSaved, pushHistory, setSelectedNode])

  const handleEdgesChange: OnEdgesChange = useCallback((changes) => {
    const removed = changes.filter((c) => c.type === 'remove').map((c) => c.id)
    setEdges((eds) => applyEdgeChangesLocal(changes, eds))
    if (removed.length) {
      pushHistory()
      setSaveState('saving')
      Promise.all(removed.map((id) => api.deleteEdge(boardId, id)))
        .then(() => { flashSaved(); bumpData() }).catch(() => setSaveState('error'))
    }
  }, [boardId, bumpData, flashSaved, pushHistory])

  const onConnect: OnConnect = useCallback((conn: Connection) => {
    if (!conn.source || !conn.target || conn.source === conn.target) return
    pushHistory()
    const edge: RFEdge = {
      id: uid('e'), source: conn.source, target: conn.target,
      sourceHandle: conn.sourceHandle, targetHandle: conn.targetHandle,
    }
    setEdges((eds) => [...eds, edge])
    setSaveState('saving')
    api.saveEdge(boardId, fromRFEdge(edge, boardId)).then(flashSaved).catch(() => setSaveState('error'))
  }, [boardId, flashSaved, pushHistory])

  const dims = (n: OVFlowNode) => ({
    w: n.measured?.width ?? n.width ?? 240,
    h: n.measured?.height ?? n.height ?? 140,
  })

  const computeSnap = useCallback((node: OVFlowNode, others: OVFlowNode[], threshold: number) => {
    const { w, h } = dims(node)
    const x = node.position.x, y = node.position.y
    const xLines = [x, x + w / 2, x + w]
    const yLines = [y, y + h / 2, y + h]
    let bestX: { line: number; delta: number } | null = null
    let bestY: { line: number; delta: number } | null = null
    for (const o of others) {
      const od = dims(o)
      for (const tx of [o.position.x, o.position.x + od.w / 2, o.position.x + od.w]) {
        for (const l of xLines) {
          const d = tx - l
          if (Math.abs(d) <= threshold && (!bestX || Math.abs(d) < Math.abs(bestX.delta))) bestX = { line: tx, delta: d }
        }
      }
      for (const ty of [o.position.y, o.position.y + od.h / 2, o.position.y + od.h]) {
        for (const l of yLines) {
          const d = ty - l
          if (Math.abs(d) <= threshold && (!bestY || Math.abs(d) < Math.abs(bestY.delta))) bestY = { line: ty, delta: d }
        }
      }
    }
    return { x: bestX ? x + bestX.delta : x, y: bestY ? y + bestY.delta : y, guideX: bestX?.line ?? null, guideY: bestY?.line ?? null }
  }, [])

  const onNodeDragStart = useCallback((_e: unknown, node: OVFlowNode) => {
    pushHistory()
    groupDeltaRef.current = node.type === 'group' ? { id: node.id, last: { ...node.position } } : null
    pendingSnapRef.current = null
  }, [pushHistory])

  const onNodeDrag = useCallback((_e: unknown, node: OVFlowNode) => {
    if (node.id.startsWith('preview-')) return
    if (node.type === 'group') {
      const gd = groupDeltaRef.current
      if (!gd || gd.id !== node.id) return
      const dx = node.position.x - gd.last.x
      const dy = node.position.y - gd.last.y
      if (!dx && !dy) return
      gd.last = { ...node.position }
      const members = new Set<string>(Array.isArray(node.data.memberIds) ? (node.data.memberIds as string[]) : [])
      setNodes((nds) => nds.map((n) => (members.has(n.id) ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } } : n)))
      return
    }
    const others = stateRef.current.nodes.filter((n) => n.id !== node.id && n.type !== 'group' && !n.id.startsWith('preview-'))
    const s = computeSnap(node, others, 6 / Math.max(zoom, 0.2))
    pendingSnapRef.current = { id: node.id, x: s.x, y: s.y }
    setGuides((g) => (g.vx === s.guideX && g.hy === s.guideY ? g : { vx: s.guideX, hy: s.guideY }))
  }, [computeSnap, zoom])

  const onNodeDragStop = useCallback((_e: unknown, node: OVFlowNode, dragged: OVFlowNode[]) => {
    setGuides({ vx: null, hy: null })
    setSaveState('saving')
    const finish = (toSave: OVFlowNode[]) => {
      Promise.all(toSave.map((n) => api.saveNode(boardId, fromRFNode(n, boardId))))
        .then(() => { flashSaved(); bumpData() }).catch(() => setSaveState('error'))
    }
    if (node.type === 'group') {
      const gd = groupDeltaRef.current
      groupDeltaRef.current = null
      const members = new Set<string>(Array.isArray(node.data.memberIds) ? (node.data.memberIds as string[]) : [])
      let live = stateRef.current.nodes
      const dx = gd && gd.id === node.id ? node.position.x - gd.last.x : 0
      const dy = gd && gd.id === node.id ? node.position.y - gd.last.y : 0
      if (dx || dy) {
        live = live.map((n) => (members.has(n.id) ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } } : n))
        setNodes(live)
      }
      const memberNodes = live.filter((n) => members.has(n.id))
      const groupNode: OVFlowNode = { ...(live.find((n) => n.id === node.id) || node), position: { ...node.position } }
      finish([groupNode, ...memberNodes])
      return
    }
    const snapPos = pendingSnapRef.current && pendingSnapRef.current.id === node.id ? pendingSnapRef.current : null
    pendingSnapRef.current = null
    let live = stateRef.current.nodes
    if (snapPos) {
      live = live.map((n) => (n.id === node.id ? { ...n, position: { x: snapPos.x, y: snapPos.y } } : n))
      setNodes(live)
      const sel = useUI.getState().selectedNode
      if (sel && sel.id === node.id) {
        const updated = live.find((n) => n.id === node.id)
        if (updated) setSelectedNode({ ...sel, ...fromRFNode(updated, boardId) })
      }
    }
    const ids = new Set(dragged.map((d) => d.id))
    const primary = live.find((n) => n.id === node.id) || node
    const toSave = [primary, ...live.filter((n) => ids.has(n.id) && n.id !== primary.id)]
    finish(toSave)
  }, [boardId, bumpData, flashSaved, setSelectedNode])

  const ctx = useMemo<CanvasActionsShape>(() => ({
    onResize: (id, p) => {
      if (!resizing.current) { pushHistory(); resizing.current = true }
      setNodes((nds) => nds.map((n) => n.id === id ? { ...n, position: { x: p.x, y: p.y }, width: p.width, height: p.height } : n))
      const sel = useUI.getState().selectedNode
      if (sel && sel.id === id) setSelectedNode({ ...sel, x: p.x, y: p.y, width: p.width, height: p.height })
    },
    onResizeEnd: (id, p) => {
      resizing.current = false
      const cur = stateRef.current.nodes.find((n) => n.id === id)
      if (cur) {
        const merged: OVFlowNode = { ...cur, position: { x: p.x, y: p.y }, width: p.width, height: p.height }
        saveNodeNow(merged)
      }
    },
  }), [pushHistory, saveNodeNow, setSelectedNode])

  const onSelectionChange = useCallback(({ nodes: sel }: OnSelectionChangeParams) => {
    selIds.current = sel.filter((n) => !n.id.startsWith('preview-')).map((n) => n.id)
    setSelCount(selIds.current.length)
    setSelHasGroup(sel.some((n) => !n.id.startsWith('preview-') && n.type === 'group'))
    const picked = sel.find((n) => !n.id.startsWith('preview-')) as OVFlowNode | undefined
    setSelectedNode(picked ? fromRFNode(picked, boardId) : null)
  }, [boardId, setSelectedNode])

  // --- Keyboard shortcuts ---
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo(); else undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault(); redo()
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault(); persistAll(stateRef.current.nodes, stateRef.current.edges)
      } else if (!mod && e.key.toLowerCase() === 'g') {
        setSnap((s) => !s)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, persistAll])

  // --- Add elements ---
  const center = () => {
    const rect = wrapperRef.current?.getBoundingClientRect()
    const x = rect ? rect.x + rect.width / 2 : 600
    const y = rect ? rect.y + rect.height / 2 : 400
    return rf.screenToFlowPosition({ x, y })
  }

  const addNode = (type: string, payload: Record<string, unknown>, size = { w: 240, h: 140 }) => {
    pushHistory()
    const c = center()
    const offset = (stateRef.current.nodes.length % 5) * 22
    const node: OVFlowNode = {
      id: uid('n'), type, position: { x: Math.round((c.x - size.w / 2 + offset) / 16) * 16, y: Math.round((c.y - size.h / 2 + offset) / 16) * 16 },
      width: size.w, height: size.h, data: payload,
    }
    setNodes((nds) => [...nds, node])
    saveNodeNow(node)
    setMenu(null)
  }

  const openMenu = async (key: string) => {
    if (menu === key) { setMenu(null); return }
    setMenu(key)
    if (key === 'task' && !tasks) {
      try { setTasks(await api.tasks()) } catch { setTasks([]) }
    }
  }

  // --- AI canvas commands ---
  const runPlan = async () => {
    if (!cmd.trim() || planning) return
    setPlanning(true); setCmdMsg(null); setPlan(null)
    try {
      const p = await api.planCanvas(boardId, { command: cmd, project_id: cmdProject ? Number(cmdProject) : null, selection: selIds.current })
      if (p.kind === 'error') setCmdMsg({ kind: 'error', text: p.summary })
      else if (p.kind === 'unknown') setCmdMsg({ kind: 'unknown', text: p.summary })
      else setPlan(p)
    } catch (e) {
      setCmdMsg({ kind: 'error', text: (e as Error).message })
    } finally { setPlanning(false) }
  }

  const approvePlan = async () => {
    if (!plan || applying) return
    setApplying(true)
    try {
      const res = await api.applyPlan(boardId, plan)
      pushHistory()
      setNodes(res.board.nodes.map(toRFNode))
      setEdges(res.board.edges.map(toRFEdge))
      setSelectedNode(null)
      notify('Plano aplicado', plan.summary, 'success')
      setPlan(null); setCmd(''); bumpData(); flashSaved()
      setTimeout(() => rf.fitView({ padding: 0.2, duration: 300 }), 100)
    } catch (e) {
      notify('Falha ao aplicar plano', (e as Error).message, 'error')
    } finally { setApplying(false) }
  }

  useEffect(() => {
    if (!plan) return
    const t = setTimeout(() => rf.fitView({ padding: 0.2, duration: 250 }), 80)
    return () => clearTimeout(t)
  }, [plan, rf])

  // --- Preview overlay ---
  const display = useMemo(() => {
    // Group containers render behind everything else
    const baseNodes = [...nodes.filter((n) => n.type === 'group'), ...nodes.filter((n) => n.type !== 'group')]
    if (!plan) return { nodes: baseNodes, edges, ghostIds: new Set<string>() }
    const moveIds = new Set(plan.moves.map((m) => m.id))
    const ghostIds = new Set<string>()
    const ghostNodes: OVFlowNode[] = plan.creates.map((n) => {
      const id = `preview-${n.id}`
      ghostIds.add(n.id)
      return { ...toRFNode(n), id, className: 'preview-ghost', selectable: false, draggable: false, connectable: false }
    })
    const createIds = new Set(plan.creates.map((n) => n.id))
    const ghostEdges: RFEdge[] = plan.edges.filter((e) => createIds.has(e.source) && createIds.has(e.target)).map((e) => ({
      id: `preview-${e.id}`, source: `preview-${e.source}`, target: `preview-${e.target}`, label: e.label || undefined, className: 'preview-ghost',
    }))
    return {
      nodes: [...baseNodes.map((n) => moveIds.has(n.id) ? { ...n, className: 'move-target' } : n), ...ghostNodes],
      edges: [...edges, ...ghostEdges], ghostIds,
    }
  }, [nodes, edges, plan])

  // --- Sprint 2: alignment, groups, templates, export/import ---
  const selectedReal = () => stateRef.current.nodes.filter((n) => selIds.current.includes(n.id) && n.type !== 'group')

  const alignSelected = (mode: 'left' | 'right' | 'top' | 'bottom' | 'hcenter' | 'vcenter' | 'dist-h' | 'dist-v') => {
    const sel = selectedReal()
    if (sel.length < 2) return
    pushHistory()
    const pos = new Map<string, { x: number; y: number }>()
    sel.forEach((n) => pos.set(n.id, { ...n.position }))
    if (mode === 'left' || mode === 'right' || mode === 'hcenter') {
      const x0 = Math.min(...sel.map((n) => n.position.x))
      const x1 = Math.max(...sel.map((n) => n.position.x + dims(n).w))
      for (const n of sel) {
        const p = pos.get(n.id)!
        if (mode === 'left') p.x = x0
        else if (mode === 'right') p.x = x1 - dims(n).w
        else p.x = (x0 + x1) / 2 - dims(n).w / 2
      }
    } else if (mode === 'top' || mode === 'bottom' || mode === 'vcenter') {
      const y0 = Math.min(...sel.map((n) => n.position.y))
      const y1 = Math.max(...sel.map((n) => n.position.y + dims(n).h))
      for (const n of sel) {
        const p = pos.get(n.id)!
        if (mode === 'top') p.y = y0
        else if (mode === 'bottom') p.y = y1 - dims(n).h
        else p.y = (y0 + y1) / 2 - dims(n).h / 2
      }
    } else if (mode === 'dist-h') {
      const sorted = [...sel].sort((a, b) => a.position.x - b.position.x)
      const first = sorted[0], last = sorted[sorted.length - 1]
      const span = last.position.x + dims(last).w - first.position.x
      const totalW = sorted.reduce((s, n) => s + dims(n).w, 0)
      const gap = (span - totalW) / (sorted.length - 1)
      let cursor = first.position.x
      for (const n of sorted) { pos.get(n.id)!.x = cursor; cursor += dims(n).w + gap }
    } else if (mode === 'dist-v') {
      const sorted = [...sel].sort((a, b) => a.position.y - b.position.y)
      const first = sorted[0], last = sorted[sorted.length - 1]
      const span = last.position.y + dims(last).h - first.position.y
      const totalH = sorted.reduce((s, n) => s + dims(n).h, 0)
      const gap = (span - totalH) / (sorted.length - 1)
      let cursor = first.position.y
      for (const n of sorted) { pos.get(n.id)!.y = cursor; cursor += dims(n).h + gap }
    }
    const nextNodes = stateRef.current.nodes.map((n) => {
      const p = pos.get(n.id)
      return p && (p.x !== n.position.x || p.y !== n.position.y) ? { ...n, position: { x: Math.round(p.x), y: Math.round(p.y) } } : n
    })
    setNodes(nextNodes)
    persistAll(nextNodes, stateRef.current.edges).then(() => bumpData())
  }

  const groupSelected = () => {
    const sel = selectedReal()
    if (sel.length < 2) return
    pushHistory()
    const pad = 36
    const minX = Math.min(...sel.map((n) => n.position.x)) - pad
    const minY = Math.min(...sel.map((n) => n.position.y)) - pad - 16
    const maxX = Math.max(...sel.map((n) => n.position.x + dims(n).w)) + pad
    const maxY = Math.max(...sel.map((n) => n.position.y + dims(n).h)) + pad
    const group: OVFlowNode = {
      id: uid('g'), type: 'group', position: { x: Math.round(minX), y: Math.round(minY) },
      width: Math.round(maxX - minX), height: Math.round(maxY - minY),
      data: { title: `Grupo ${stateRef.current.nodes.filter((n) => n.type === 'group').length + 1}`, memberIds: sel.map((n) => n.id) },
    }
    const nextNodes = [group, ...stateRef.current.nodes]
    setNodes(nextNodes)
    persistAll(nextNodes, stateRef.current.edges).then(() => bumpData())
    notify('Elementos agrupados', 'Arraste o grupo para mover todos os elementos.', 'success')
  }

  const ungroupSelected = () => {
    const gs = stateRef.current.nodes.filter((n) => selIds.current.includes(n.id) && n.type === 'group')
    if (!gs.length) return
    pushHistory()
    const removeIds = new Set(gs.map((g) => g.id))
    const nextNodes = stateRef.current.nodes.filter((n) => !removeIds.has(n.id))
    setNodes(nextNodes); setSelectedNode(null); setSelHasGroup(false); setSelCount(0)
    setSaveState('saving')
    Promise.all(gs.map((g) => api.deleteNode(boardId, g.id)))
      .then(() => persistAll(nextNodes, stateRef.current.edges))
      .catch(() => setSaveState('error'))
  }

  const insertTemplate = (key: string) => {
    const tpl = TEMPLATES.find((t) => t.key === key)
    if (!tpl) return
    setMenu(null)
    pushHistory()
    const c = center()
    const def = tpl.build({ x: Math.round((c.x - 520) / 16) * 16, y: Math.round((c.y - 300) / 16) * 16 })
    const idMap: Record<string, string> = {}
    const newNodes: OVFlowNode[] = def.nodes.map((n) => {
      const id = uid('n'); idMap[n.key] = id
      return { id, type: n.type, position: { x: n.x, y: n.y }, width: n.w, height: n.h, data: { ...n.data } }
    })
    const newEdges: RFEdge[] = def.edges.map((e) => ({ id: uid('e'), source: idMap[e.source], target: idMap[e.target], label: e.label })).filter((e) => e.source && e.target)
    const nextNodes = [...stateRef.current.nodes, ...newNodes]
    const nextEdges = [...stateRef.current.edges, ...newEdges]
    setNodes(nextNodes); setEdges(nextEdges)
    persistAll(nextNodes, nextEdges).then(() => bumpData())
    notify('Template inserido', tpl.label, 'success')
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 250 }), 80)
  }

  const downloadUrl = (url: string, filename: string) => {
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  }

  const captureCanvas = async () => {
    const live = stateRef.current.nodes
    if (live.length === 0) throw new Error('O canvas está vazio.')
    const pad = 48
    const minX = Math.min(...live.map((n) => n.position.x)) - pad
    const minY = Math.min(...live.map((n) => n.position.y)) - pad
    const maxX = Math.max(...live.map((n) => n.position.x + dims(n).w)) + pad
    const maxY = Math.max(...live.map((n) => n.position.y + dims(n).h)) + pad
    const width = Math.ceil(maxX - minX), height = Math.ceil(maxY - minY)
    const viewportEl = wrapperRef.current?.querySelector('.react-flow__viewport') as HTMLElement | null
    if (!viewportEl) throw new Error('Canvas não encontrado.')
    const dataUrl = await toPng(viewportEl, {
      backgroundColor: '#08090b', width, height, pixelRatio: 1.5,
      style: { width: `${width}px`, height: `${height}px`, transform: `translate(${-minX}px, ${-minY}px) scale(1)` },
    })
    return { dataUrl, width, height }
  }

  const exportPng = async () => {
    if (exporting) return
    setExporting('png')
    try {
      const { dataUrl } = await captureCanvas()
      downloadUrl(dataUrl, `${board.name.replace(/[^\w\-À-ÿ ]+/g, '')}.png`)
      notify('PNG exportado', 'Imagem do canvas guardada no computador.', 'success')
    } catch (e) { notify('Erro ao exportar PNG', (e as Error).message, 'error') } finally { setExporting(null) }
  }

  const exportPdf = async () => {
    if (exporting) return
    setExporting('pdf')
    try {
      const { dataUrl, width, height } = await captureCanvas()
      const landscape = width >= height
      const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
      const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight(), margin = 24
      const w = pw - margin * 2
      const h = Math.min(ph - margin * 2, (height / width) * w)
      pdf.addImage(dataUrl, 'PNG', margin, margin, w, Math.max(h, 10))
      pdf.save(`${board.name.replace(/[^\w\-À-ÿ ]+/g, '')}.pdf`)
      notify('PDF exportado', 'Documento do canvas guardado no computador.', 'success')
    } catch (e) { notify('Erro ao exportar PDF', (e as Error).message, 'error') } finally { setExporting(null) }
  }

  const exportJson = async () => {
    try {
      const data = await api.exportBoard(boardId)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      downloadUrl(url, `${board.name.replace(/[^\w\-À-ÿ ]+/g, '')}.omniview.json`)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      notify('Diagrama exportado', 'Ficheiro JSON guardado no computador.', 'success')
    } catch (e) { notify('Erro ao exportar', (e as Error).message, 'error') }
  }

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text())
      const res = await api.importBoard(parsed)
      notify('Diagrama importado', `Novo board “${res.board.name}” com ${res.imported_nodes} elemento(s) e ${res.imported_edges} ligação(ões).`, 'success')
      onImported(res.board.id)
    } catch (e) { notify('Erro ao importar', (e as Error).message, 'error') }
  }

  const saveLabel = saveState === 'saving' ? 'A guardar…' : saveState === 'error' ? 'Erro ao guardar' : savedAt ? `Guardado ${savedAt.toLocaleTimeString('pt-PT')}` : 'Guardado'

  return (
    <CanvasCtx.Provider value={ctx}>
      <div ref={wrapperRef} className="h-full w-full relative">
        <input ref={importRef} type="file" accept="application/json,.json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = '' }} />
        <ReactFlow
          nodes={display.nodes}
          edges={display.edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={onConnect}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          onSelectionChange={onSelectionChange}
          snapToGrid={snap}
          snapGrid={[16, 16]}
          deleteKeyCode={['Delete', 'Backspace']}
          multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
          selectionKeyCode="Shift"
          panOnScroll
          selectionOnDrag={false}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          minZoom={0.15}
          maxZoom={2.5}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={'dots' as never} gap={24} size={1.2} color="#1f242e" />
          <MiniMap pannable zoomable nodeColor={(n) => ((n.data as { color?: string })?.color) || '#1e293b'} maskColor="rgba(8,9,11,0.72)" />

          {/* Left toolbar */}
          <div className="absolute top-4 left-4 z-20 flex flex-col gap-1 items-start">
            <div className="brutal bg-ink-900 p-1 flex flex-col gap-0.5">
              {[
                { k: 'sticky', icon: StickyNote, label: 'Sticky note' },
                { k: 'heading', icon: Heading1, label: 'Título / secção' },
                { k: 'text', icon: Type, label: 'Texto livre' },
                { k: 'shape', icon: Square, label: 'Forma' },
                { k: 'project', icon: FolderKanban, label: 'Card de projeto' },
                { k: 'task', icon: ListChecks, label: 'Card de tarefa' },
                { k: 'chart', icon: BarChart3, label: 'Gráfico' },
              ].map((t) => (
                <button key={t.k} title={t.label}
                  onClick={() => {
                    if (t.k === 'sticky') addNode('sticky', { text: '', color: '#1e293b' }, { w: 240, h: 160 })
                    else if (t.k === 'heading') addNode('heading', { text: 'Título', color: '#312e81' }, { w: 360, h: 64 })
                    else if (t.k === 'text') addNode('text', { text: 'Texto livre…', color: 'transparent' }, { w: 260, h: 100 })
                    else if (t.k === 'shape') addNode('shape', { text: 'Forma', color: '#0c4a6e' }, { w: 200, h: 120 })
                    else openMenu(t.k)
                  }}
                  className={`w-9 h-8 flex items-center justify-center cursor-pointer transition-colors ${menu === t.k ? 'bg-acid text-ink-950' : 'text-ink-300 hover:text-acid hover:bg-ink-800'}`}>
                  <t.icon size={16} />
                </button>
              ))}
              <div className="w-9 h-px bg-ink-700 my-0.5" />
              <button title="Templates" onClick={() => openMenu('templates')}
                className={`w-9 h-8 flex items-center justify-center cursor-pointer transition-colors ${menu === 'templates' ? 'bg-acid text-ink-950' : 'text-ink-300 hover:text-acid hover:bg-ink-800'}`}>
                <LayoutTemplate size={16} />
              </button>
              <button title="Exportar como PNG" onClick={exportPng} disabled={!!exporting}
                className="w-9 h-8 flex items-center justify-center cursor-pointer transition-colors text-ink-300 hover:text-acid hover:bg-ink-800 disabled:opacity-40">
                <ImageIcon size={16} />
              </button>
              <button title="Exportar como PDF" onClick={exportPdf} disabled={!!exporting}
                className="w-9 h-8 flex items-center justify-center cursor-pointer transition-colors text-ink-300 hover:text-acid hover:bg-ink-800 disabled:opacity-40">
                <FileDown size={16} />
              </button>
              <button title="Exportar diagrama (JSON)" onClick={exportJson}
                className="w-9 h-8 flex items-center justify-center cursor-pointer transition-colors text-ink-300 hover:text-acid hover:bg-ink-800">
                <FileJson size={16} />
              </button>
              <button title="Importar diagrama (JSON)" onClick={() => importRef.current?.click()}
                className="w-9 h-8 flex items-center justify-center cursor-pointer transition-colors text-ink-300 hover:text-acid hover:bg-ink-800">
                <Upload size={16} />
              </button>
            </div>

            {menu === 'templates' && (
              <div className="absolute left-[calc(100%+8px)] top-0 brutal bg-ink-900 w-[260px] max-h-[calc(100vh-110px)] overflow-y-auto anim-in">
                <div className="px-3 py-2 border-b border-ink-700 mono-label">Inserir template</div>
                {TEMPLATES.map((t) => (
                  <button key={t.key} onClick={() => insertTemplate(t.key)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-ink-800 cursor-pointer border-b border-ink-800">
                    <div>{t.label}</div>
                    <div className="text-[10px] text-ink-500">{t.description}</div>
                  </button>
                ))}
              </div>
            )}

            {menu === 'project' && (
              <div className="absolute left-[calc(100%+8px)] top-0 brutal bg-ink-900 w-[230px] max-h-[calc(100vh-110px)] overflow-y-auto anim-in">
                <div className="px-3 py-2 border-b border-ink-700 mono-label">Inserir card de projeto</div>
                {projects.length === 0 && <div className="p-3 text-[11px] text-ink-500">Sem projetos. Crie um em Projects.</div>}
                {projects.map((p) => (
                  <button key={p.id} onClick={() => addNode('project', { title: p.name, status: p.status, projectId: p.id, color: '#312e81' }, { w: 260, h: 120 })}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-ink-800 cursor-pointer border-b border-ink-800">{p.name}</button>
                ))}
              </div>
            )}
            {menu === 'task' && (
              <div className="absolute left-[calc(100%+8px)] top-0 brutal bg-ink-900 w-[260px] max-h-[calc(100vh-110px)] overflow-y-auto anim-in">
                <div className="px-3 py-2 border-b border-ink-700 mono-label">Inserir card de tarefa</div>
                {!tasks && <div className="p-3 text-[11px] text-ink-500">A carregar…</div>}
                {tasks && tasks.length === 0 && <div className="p-3 text-[11px] text-ink-500">Sem tarefas.</div>}
                {tasks?.map((t) => (
                  <button key={t.id} onClick={() => addNode('task', { title: t.title, status: t.status, priority: t.priority, taskId: t.id, due_date: t.due_date, color: t.status === 'done' ? '#064e3b' : '#0c4a6e' }, { w: 260, h: 110 })}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-ink-800 cursor-pointer border-b border-ink-800">
                    <div className="truncate">{t.title}</div>
                    <div className="text-[10px] text-ink-500">{t.status} · {t.priority}</div>
                  </button>
                ))}
              </div>
            )}
            {menu === 'chart' && (
              <div className="absolute left-[calc(100%+8px)] top-0 brutal bg-ink-900 w-[260px] max-h-[calc(100vh-110px)] overflow-y-auto anim-in">
                <div className="px-3 py-2 border-b border-ink-700 mono-label">Inserir gráfico (dados reais)</div>
                {CHART_OPTIONS.map((c) => (
                  <button key={c.metric} onClick={() => addNode('chart', { title: c.title, metric: c.metric, color: '#0c4a6e' }, { w: 460, h: 300 })}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-ink-800 cursor-pointer border-b border-ink-800">{c.title}</button>
                ))}
              </div>
            )}
          </div>

          {/* Align / distribute / group bar (when 2+ selected or a group is selected) */}
          {(selCount >= 2 || selHasGroup) && (
            <div className="absolute bottom-16 left-4 z-20 flex items-center gap-0.5 brutal bg-ink-900 p-1 anim-in">
              {selCount >= 2 && (
                <>
                  {([['Esq', 'Alinhar à esquerda', 'left'], ['Centro H', 'Centrar horizontalmente', 'hcenter'], ['Dir', 'Alinhar à direita', 'right'],
                  ['Topo', 'Alinhar ao topo', 'top'], ['Centro V', 'Centrar verticalmente', 'vcenter'], ['Base', 'Alinhar à base', 'bottom'],
                  ['Dist H', 'Distribuir horizontalmente', 'dist-h'], ['Dist V', 'Distribuir verticalmente', 'dist-v']] as const).map(([label, title, mode]) => (
                    <button key={mode} title={title} onClick={() => alignSelected(mode)}
                      className="px-2 h-8 font-mono text-[10px] text-ink-300 hover:text-acid hover:bg-ink-800 cursor-pointer">{label}</button>
                  ))}
                  <div className="w-px h-5 bg-ink-700 mx-0.5" />
                  <button title="Agrupar seleção" onClick={groupSelected}
                    className="px-2 h-8 flex items-center gap-1 font-mono text-[10px] text-ink-300 hover:text-acid hover:bg-ink-800 cursor-pointer"><GroupIcon size={13} /> Agrupar</button>
                </>
              )}
              {selHasGroup && (
                <button title="Desagrupar (remove o grupo, mantém os elementos)" onClick={ungroupSelected}
                  className="px-2 h-8 flex items-center gap-1 font-mono text-[10px] text-ink-300 hover:text-rose hover:bg-ink-800 cursor-pointer"><Ungroup size={13} /> Desagrupar</button>
              )}
            </div>
          )}

          {/* Bottom-left controls */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 brutal bg-ink-900 p-1">
            <ToolBtn title="Zoom in" onClick={() => rf.zoomIn()}><ZoomIn size={15} /></ToolBtn>
            <span className="font-mono text-[10px] text-ink-400 w-10 text-center">{Math.round(zoom * 100)}%</span>
            <ToolBtn title="Zoom out" onClick={() => rf.zoomOut()}><ZoomOut size={15} /></ToolBtn>
            <ToolBtn title="Ajustar à vista" onClick={() => rf.fitView({ padding: 0.2 })}><Maximize size={14} /></ToolBtn>
            <div className="w-px h-5 bg-ink-700 mx-0.5" />
            <ToolBtn title="Undo (Ctrl+Z)" onClick={undo} disabled={history.current.undo.length === 0} dataVer={histVer}><Undo2 size={15} /></ToolBtn>
            <ToolBtn title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={history.current.redo.length === 0} dataVer={histVer}><Redo2 size={15} /></ToolBtn>
            <div className="w-px h-5 bg-ink-700 mx-0.5" />
            <ToolBtn title="Snap to grid (G)" onClick={() => setSnap((s) => !s)} active={snap}><Grid3X3 size={14} /></ToolBtn>
          </div>

          {/* Top-right autosave */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-2 brutal bg-ink-900 px-2.5 py-1.5">
            {saveState === 'saving' ? <Loader2 size={12} className="animate-spin text-amber" /> : saveState === 'error' ? <AlertTriangle size={12} className="text-rose" /> : <Check size={12} className="text-acid" />}
            <span className={`text-[10px] font-mono ${saveState === 'error' ? 'text-rose' : 'text-ink-400'}`}>{saveLabel}</span>
            <span className="text-[10px] font-mono text-ink-600">· {nodes.length} elem · {edges.length} lig.</span>
          </div>

          {/* AI canvas command bar */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(720px,calc(100%-140px))]">
            {plan && (
              <div className="brutal bg-ink-900 border-acid mb-2 p-3 anim-in">
                <div className="flex items-start gap-2">
                  <Sparkles size={15} className="text-acid mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-ink-100">Pré-visualização do plano — aprovação necessária</div>
                    <div className="text-[12px] text-ink-300 mt-1">{plan.summary}</div>
                    <div className="flex flex-wrap gap-2 mt-2 text-[10px] font-mono text-ink-400">
                      <span className="border border-ink-700 px-1.5 py-0.5">+{plan.creates.length} novo(s)</span>
                      <span className="border border-ink-700 px-1.5 py-0.5">↔ {plan.moves.length} movido(s)</span>
                      <span className="border border-ink-700 px-1.5 py-0.5">→ {plan.edges.length} ligação(ões)</span>
                      <span className="border border-ink-700 px-1.5 py-0.5">tipo: {plan.kind}</span>
                    </div>
                    {plan.notes && <div className="text-[11px] text-ink-400 mt-1.5">{plan.notes}</div>}
                    {plan.moves.length > 0 && <div className="text-[10px] text-amber mt-1">Elementos em âmbar tracejado serão reposicionados. Fantasmas a tracejado serão criados.</div>}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Btn variant="primary" onClick={approvePlan} disabled={applying}><Check size={13} /> {applying ? 'A aplicar…' : 'Aprovar e aplicar'}</Btn>
                    <Btn variant="ghost" onClick={() => setPlan(null)}><X size={13} /> Cancelar</Btn>
                  </div>
                </div>
              </div>
            )}
            {cmdMsg && (
              <div className={`mb-2 p-2.5 text-[11.5px] border anim-in ${cmdMsg.kind === 'error' ? 'bg-[#2a1116] border-[#5b2530] text-rose' : 'bg-ink-900 border-ink-600 text-ink-300'}`}>
                {cmdMsg.text}
                <button onClick={() => setCmdMsg(null)} className="ml-2 text-ink-500 hover:text-ink-100 cursor-pointer"><X size={11} className="inline" /></button>
              </div>
            )}
            <div className="brutal bg-ink-900 p-1.5 flex items-center gap-1.5">
              <Sparkles size={15} className="text-acid ml-1.5 shrink-0" />
              <input value={cmd} onChange={(e) => setCmd(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') runPlan() }}
                placeholder='Comando para o canvas: "cria uma matriz SWOT", "organiza este projeto numa roadmap", "cria um gráfico de produtividade"…'
                className="flex-1 bg-ink-950 border border-ink-700 px-2.5 py-1.5 text-xs outline-none focus:border-acid placeholder:text-ink-500 min-w-0" />
              <Select value={cmdProject} onChange={(e) => setCmdProject(e.target.value)} title="Projeto usado pelas ações da IA" className="w-[140px] text-[11px] py-1.5">
                <option value="">Sem projeto</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
              <Btn variant="primary" onClick={runPlan} disabled={planning || !cmd.trim()}>
                {planning ? <Loader2 size={13} className="animate-spin" /> : <Rocket size={13} />} Planear
              </Btn>
            </div>
          </div>
        </ReactFlow>
        {/* Alignment guides (flow coordinates projected to screen) */}
        {guides.vx != null && <div className="absolute top-0 bottom-0 w-px bg-cyan z-30 pointer-events-none" style={{ left: vx + guides.vx * zoom }} />}
        {guides.hy != null && <div className="absolute left-0 right-0 h-px bg-cyan z-30 pointer-events-none" style={{ top: vy + guides.hy * zoom }} />}
      </div>
    </CanvasCtx.Provider>
  )
}

function ToolBtn({ children, title, onClick, disabled, active, dataVer }: {
  children: React.ReactNode; title: string; onClick: () => void; disabled?: boolean; active?: boolean; dataVer?: number
}) {
  return (
    <button title={title} onClick={onClick} disabled={disabled} data-v={dataVer}
      className={`w-8 h-8 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${active ? 'bg-acid text-ink-950' : 'text-ink-300 hover:text-acid hover:bg-ink-800'}`}>
      {children}
    </button>
  )
}

type CanvasActionsShape = CanvasActions

export default function CanvasPage() {
  const [params, setParams] = useSearchParams()
  const notify = useUI((s) => s.notify)
  const [boards, setBoards] = useState<Board[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [boardId, setBoardId] = useState<number | null>(null)
  const [data, setData] = useState<BoardData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [newBoard, setNewBoard] = useState<{ open: boolean; name: string; project_id: string }>({ open: false, name: '', project_id: '' })
  const [delBoard, setDelBoard] = useState<Board | null>(null)

  const loadBoards = useCallback(async () => {
    const [b, p] = await Promise.all([api.boards(), api.projects()])
    setBoards(b); setProjects(p)
    return b
  }, [])

  useEffect(() => {
    loadBoards().then((b) => {
      const wanted = Number(params.get('board'))
      const initial = b.find((x) => x.id === wanted) || b[0]
      if (initial) setBoardId(initial.id)
    }).catch((e) => setErr(e.message))
  }, [])

  useEffect(() => {
    if (!boardId) return
    setData(null); setErr(null)
    api.board(boardId).then(setData).catch((e) => setErr(e.message))
  }, [boardId])

  const selectBoard = (id: number) => {
    setBoardId(id)
    setParams({ board: String(id) }, { replace: true })
  }

  const createBoard = async () => {
    if (!newBoard.name.trim()) return
    try {
      const b = await api.createBoard({ name: newBoard.name.trim(), project_id: newBoard.project_id ? Number(newBoard.project_id) : null })
      setNewBoard({ open: false, name: '', project_id: '' })
      await loadBoards()
      selectBoard(b.id)
      notify('Board criado', b.name, 'success')
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const removeBoard = async () => {
    if (!delBoard) return
    try {
      await api.deleteBoard(delBoard.id)
      const rest = await loadBoards()
      setDelBoard(null)
      if (rest.length) selectBoard(rest[0].id)
      notify('Board apagado', delBoard.name, 'info')
    } catch (e) { notify('Erro', (e as Error).message, 'error') }
  }

  const current = boards.find((b) => b.id === boardId)

  return (
    <div className="h-full flex flex-col">
      <div className="h-12 shrink-0 border-b border-ink-700 bg-ink-900 flex items-center gap-2 px-3">
        <Layers size={14} className="text-acid" />
        <Select value={boardId ?? ''} onChange={(e) => selectBoard(Number(e.target.value))} className="w-[190px] text-xs py-1">
          {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Btn onClick={() => setNewBoard({ open: true, name: '', project_id: '' })}><Plus size={13} /> Board</Btn>
        {current && (
          <Btn variant="ghost" onClick={() => setDelBoard(current)} title="Apagar board atual" className="whitespace-nowrap">Apagar board</Btn>
        )}
        {current?.project_id && <span className="text-[11px] text-ink-400 ml-1 hidden xl:inline whitespace-nowrap truncate max-w-[180px]">Projeto: {projects.find((p) => p.id === current.project_id)?.name}</span>}
        <div className="ml-auto hidden 2xl:flex items-center gap-3 font-mono text-[9px] text-ink-500 whitespace-nowrap">
          <span>CTRL+Z UNDO</span><span>SHIFT+DRAG SELECIONAR</span><span>G SNAP</span>
          <span>TEMPLATES E EXPORTAÇÃO NA BARRA ESQUERDA</span>
        </div>
      </div>

      <div className="flex-1 min-h-0 relative">
        {err && <div className="p-6 text-sm text-rose">Erro: {err}</div>}
        {!err && !data && <div className="p-6 text-xs text-ink-400">A carregar canvas…</div>}
        {!err && data && (
          <ReactFlowProvider>
            <CanvasInner key={data.board.id} data={data} projects={projects} onBoardChanged={() => api.board(boardId as number).then(setData).catch(() => { })}
              onImported={(newId) => { loadBoards().then(() => selectBoard(newId)).catch(() => { }) }} />
          </ReactFlowProvider>
        )}
      </div>

      <Modal open={newBoard.open} onClose={() => setNewBoard({ ...newBoard, open: false })} title="Novo canvas" width={420}>
        <div className="space-y-3">
          <Field label="Nome *"><Input autoFocus value={newBoard.name} onChange={(e) => setNewBoard({ ...newBoard, name: e.target.value })} placeholder="Ex.: Brainstorm Q1" /></Field>
          <Field label="Associar a projeto (opcional)">
            <Select value={newBoard.project_id} onChange={(e) => setNewBoard({ ...newBoard, project_id: e.target.value })}>
              <option value="">Sem projeto</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setNewBoard({ ...newBoard, open: false })}>Cancelar</Btn>
            <Btn variant="primary" onClick={createBoard}>Criar board</Btn>
          </div>
        </div>
      </Modal>
      <Modal open={!!delBoard} onClose={() => setDelBoard(null)} title="Apagar board" width={400}>
        <p className="text-sm text-ink-300">Apagar <b>{delBoard?.name}</b> remove todos os elementos e ligações deste canvas.</p>
        <div className="flex justify-end gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setDelBoard(null)}>Cancelar</Btn>
          <Btn variant="danger" onClick={removeBoard}>Apagar</Btn>
        </div>
      </Modal>
    </div>
  )
}
