import { useEffect, useState } from 'react'
import { supabase } from '../../supabaseClient'

type Avaliacao = { id: number; estrelas: number; comentario: string | null }

export default function FeedbackRecebido() {
  const [lista, setLista] = useState<Avaliacao[]>([])

  useEffect(() => {
    supabase
      .from('avaliacoes')
      .select('id, estrelas, comentario')
      .order('created_at', { ascending: false })
      .then(({ data }) => setLista(data ?? []))
  }, [])

  return (
    <div className="mt-8 rounded-3xl bg-white p-6 shadow-xl">
      <h2 className="text-xl font-bold text-slate-800">Feedback recebido</h2>
      {lista.length === 0 && <p className="mt-2 text-sm text-slate-500">Ainda não há avaliações.</p>}
      {lista.map((a) => (
        <div key={a.id} className="mt-3 border-t border-rose-100 pt-3">
          <p className="text-amber-500">{'★'.repeat(a.estrelas)}{'☆'.repeat(5 - a.estrelas)}</p>
          {a.comentario && <p className="text-sm text-slate-600">{a.comentario}</p>}
        </div>
      ))}
    </div>
  )
}