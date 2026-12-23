import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { supabase } from '../../supabaseClient' // use o mesmo caminho da página Marvel

export default function AvaliacaoEstrelas() {
  const [params] = useSearchParams()
  const conta = params.get('conta')
  const [estrelas, setEstrelas] = useState(0)
  const [comentario, setComentario] = useState('')
  const [estado, setEstado] = useState<'inicio' | 'a-enviar' | 'enviado' | 'erro'>('inicio')

  if (!conta) return null

  const enviar = async () => {
    setEstado('a-enviar')
    const { error } = await supabase.rpc('enviar_avaliacao', {
      p_conta: conta,
      p_estrelas: estrelas,
      p_comentario: comentario,
    })
    setEstado(error ? 'erro' : 'enviado')
  }

  return (
    <section className="mx-auto max-w-md px-6 py-16">
      <div className="rounded-3xl border-4 border-violet-400 bg-zinc-900 p-6 text-center text-zinc-100">
        {estado === 'enviado' ? (
          <p className="text-xl font-bold">Obrigado! A sua mensagem foi enviada ♥</p>
        ) : (
          <>
            <h2 className="text-2xl font-bold">O que achou desta surpresa?</h2>

            <div className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEstrelas(n)}
                  aria-label={`${n} estrelas`}
                  aria-pressed={estrelas === n}
                  className={`text-4xl transition hover:scale-125 ${
                    n <= estrelas ? 'text-amber-300' : 'text-zinc-600'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>

            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="Deixe uma mensagem (opcional)"
              className="mt-4 w-full resize-none rounded-2xl bg-zinc-800 p-3 outline-none focus:ring-2 focus:ring-violet-400"
            />

            <button
              type="button"
              onClick={enviar}
              disabled={!estrelas || estado === 'a-enviar'}
              className="mt-4 w-full rounded-full bg-violet-600 py-3 font-semibold disabled:opacity-50"
            >
              {estado === 'a-enviar' ? 'A enviar...' : 'Enviar'}
            </button>

            {estado === 'erro' && (
              <p className="mt-3 text-sm text-red-400">Não foi possível enviar. Tente de novo.</p>
            )}
          </>
        )}
      </div>
    </section>
  )
}