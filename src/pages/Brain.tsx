import { useEffect } from 'react'
import { Brain as BrainIcon } from 'lucide-react'
import { ChatTab } from '../components/RightPanel'
import { useUI } from '../lib/store'

export default function Brain() {
  const ai = useUI((s) => s.aiStatus)
  const refreshAi = useUI((s) => s.refreshAiStatus)
  useEffect(() => { refreshAi() }, [refreshAi])
  return (
    <div className="h-full flex flex-col">
      <div className="px-6 pt-5 pb-3 border-b border-ink-700 flex items-center gap-3">
        <BrainIcon size={18} className="text-acid" />
        <div>
          <h1 className="text-sm font-semibold tracking-wide">Project Brain</h1>
          <p className="text-[11px] text-ink-500">Pergunte sobre os projetos reais do computador. A IA usa a análise técnica recolhida e distingue factos, inferências e sugestões.</p>
        </div>
      </div>
      <div className="flex-1 min-h-0">
        <ChatTab connected={!!ai?.connected} aiError={ai?.error || null} onRetry={refreshAi} />
      </div>
    </div>
  )
}
