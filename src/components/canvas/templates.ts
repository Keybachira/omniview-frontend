// Reusable canvas templates. Positions are relative to the template origin (top-left).
export interface TemplateNode {
  key: string
  type: string
  x: number
  y: number
  w: number
  h: number
  data: Record<string, unknown>
}
export interface TemplateEdge { source: string; target: string; label?: string }
export interface TemplateDef {
  key: string
  label: string
  description: string
  build(origin: { x: number; y: number }): { nodes: TemplateNode[]; edges: TemplateEdge[] }
}

const sticky = (key: string, x: number, y: number, text: string, color = '#1e293b'): TemplateNode =>
  ({ key, type: 'sticky', x, y, w: 240, h: 150, data: { text, color } })
const heading = (key: string, x: number, y: number, text: string, color = '#312e81'): TemplateNode =>
  ({ key, type: 'heading', x, y, w: 360, h: 64, data: { text, color } })
const shape = (key: string, x: number, y: number, text: string, color = '#0c4a6e', w = 240, h = 140): TemplateNode =>
  ({ key, type: 'shape', x, y, w, h, data: { text, color } })

export const TEMPLATES: TemplateDef[] = [
  {
    key: 'brainstorm',
    label: 'Brainstorm',
    description: 'Título + 6 sticky notes numa grelha',
    build: (o) => ({
      nodes: [
        heading('h', o.x, o.y, 'Brainstorm', '#312e81'),
        sticky('a', o.x, o.y + 92, 'Ideia 1', '#1e293b'),
        sticky('b', o.x + 272, o.y + 92, 'Ideia 2', '#064e3b'),
        sticky('c', o.x + 544, o.y + 92, 'Ideia 3', '#3b0764'),
        sticky('d', o.x, o.y + 274, 'Ideia 4', '#78350f'),
        sticky('e', o.x + 272, o.y + 274, 'Ideia 5', '#881337'),
        sticky('f', o.x + 544, o.y + 274, 'Ideia 6', '#0c4a6e'),
      ],
      edges: [],
    }),
  },
  {
    key: 'eisenhower',
    label: 'Matriz de Eisenhower',
    description: '4 quadrantes de priorização',
    build: (o) => ({
      nodes: [
        shape('q1', o.x, o.y, 'Urgente + Importante — Fazer agora', '#881337', 340, 220),
        shape('q2', o.x + 372, o.y, 'Não urgente + Importante — Planear', '#064e3b', 340, 220),
        shape('q3', o.x, o.y + 252, 'Urgente + Não importante — Delegar', '#78350f', 340, 220),
        shape('q4', o.x + 372, o.y + 252, 'Não urgente + Não importante — Eliminar', '#1e293b', 340, 220),
      ],
      edges: [],
    }),
  },
  {
    key: 'retro',
    label: 'Retrospetiva',
    description: 'Manter · Melhorar · Parar',
    build: (o) => ({
      nodes: [
        heading('h', o.x, o.y, 'Retrospetiva', '#312e81'),
        heading('c1', o.x, o.y + 92, 'Manter', '#064e3b'),
        heading('c2', o.x + 300, o.y + 92, 'Melhorar', '#78350f'),
        heading('c3', o.x + 600, o.y + 92, 'Parar', '#881337'),
        sticky('s1', o.x, o.y + 180, 'O que funcionou bem', '#064e3b'),
        sticky('s2', o.x + 300, o.y + 180, 'O que pode melhorar', '#78350f'),
        sticky('s3', o.x + 600, o.y + 180, 'O que devemos deixar de fazer', '#881337'),
      ],
      edges: [],
    }),
  },
  {
    key: 'quarters',
    label: 'Roadmap trimestral',
    description: 'Q1 a Q4 com objetivo e entregas',
    build: (o) => ({
      nodes: [
        heading('h', o.x, o.y, 'Roadmap anual', '#312e81'),
        heading('q1', o.x, o.y + 92, 'Q1', '#0c4a6e'),
        heading('q2', o.x + 300, o.y + 92, 'Q2', '#0c4a6e'),
        heading('q3', o.x + 600, o.y + 92, 'Q3', '#0c4a6e'),
        heading('q4', o.x + 900, o.y + 92, 'Q4', '#0c4a6e'),
        sticky('o1', o.x, o.y + 180, 'Objetivo Q1\n- ', '#1e293b'),
        sticky('o2', o.x + 300, o.y + 180, 'Objetivo Q2\n- ', '#1e293b'),
        sticky('o3', o.x + 600, o.y + 180, 'Objetivo Q3\n- ', '#1e293b'),
        sticky('o4', o.x + 900, o.y + 180, 'Objetivo Q4\n- ', '#1e293b'),
      ],
      edges: [
        { source: 'q1', target: 'q2', label: 'depois' },
        { source: 'q2', target: 'q3', label: 'depois' },
        { source: 'q3', target: 'q4', label: 'depois' },
      ],
    }),
  },
  {
    key: 'mindmap',
    label: 'Mapa mental',
    description: 'Tema central + 4 ramos + 4 sub-ideias',
    build: (o) => ({
      nodes: [
        shape('c', o.x + 420, o.y + 220, 'Tema central', '#312e81', 260, 120),
        sticky('b1', o.x, o.y + 100, 'Ramo 1', '#0c4a6e'),
        sticky('b2', o.x + 820, o.y + 100, 'Ramo 2', '#064e3b'),
        sticky('b3', o.x, o.y + 420, 'Ramo 3', '#78350f'),
        sticky('b4', o.x + 820, o.y + 420, 'Ramo 4', '#881337'),
      ],
      edges: [
        { source: 'c', target: 'b1' },
        { source: 'c', target: 'b2' },
        { source: 'c', target: 'b3' },
        { source: 'c', target: 'b4' },
      ],
    }),
  },
  {
    key: 'layers',
    label: 'Arquitetura em camadas',
    description: 'Interface → API → Dados',
    build: (o) => ({
      nodes: [
        shape('ui', o.x, o.y, 'Interface (frontend)', '#0c4a6e', 360, 120),
        shape('api', o.x, o.y + 180, 'API / Serviços', '#064e3b', 360, 120),
        shape('data', o.x, o.y + 360, 'Base de dados (SQLite)', '#3b0764', 360, 120),
      ],
      edges: [
        { source: 'ui', target: 'api', label: 'HTTP' },
        { source: 'api', target: 'data', label: 'SQL' },
      ],
    }),
  },
]
