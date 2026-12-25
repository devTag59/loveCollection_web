import { useEffect, useRef, useState, } from 'react'
import { useSearchParams } from 'react-router'
import type { ReactNode } from 'react'
import { supabase } from '../../supabaseClient'
import AvaliacaoEstrelas from '../components/AvaliacaoEstrelas'
import TelaBoasVindas from '../components/TelaBoasVindas'
// Estrutura de cada registo da tabela "galeria" (só fotos)
type Imagem = {
  id: number
  titulo: string
  descricao?: string | null // descrição própria da foto
  url_image?: string
  sessao?: string | null // identificador comum a tudo o que foi publicado junto
  created_at?: string | null // data de publicação (se a tabela tiver esta coluna)
}

// Estrutura de cada registo da tabela "dedicatorias" (mensagens independentes das fotos)
type Dedicatoria = {
  id: number
  sessao: string
  ordem: number // 1, 2, 3
  texto: string
}

// Uma foto já com a informação da sua posição dentro da sessão
type Momento = {
  img: Imagem
  posicao: number // 1, 2, 3...
  total: number // quantas fotos tem a sessão
  primeiraDaSessao: boolean
}

// A página é uma sequência de fotos e, no fim de cada sessão, o bloco de dedicatórias
type Item =
  | { tipo: 'foto'; momento: Momento }
  | { tipo: 'dedicatorias'; chave: string; textos: string[] }

// Imagem de substituição embutida, não depende de servidores externos
const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="533">
       <defs>
         <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
           <stop offset="0" stop-color="#fda4af"/>
           <stop offset="1" stop-color="#c4b5fd"/>
         </linearGradient>
       </defs>
       <rect width="100%" height="100%" fill="url(#g)"/>
       <text x="50%" y="50%" text-anchor="middle" fill="white" font-size="22" font-family="sans-serif">Sem foto</text>
     </svg>`
  )


// Chave da sessão (linhas antigas, sem sessão, contam como sessões isoladas)
const chaveSessao = (img: Imagem) => img.sessao ?? `solo-${img.id}`

// Calcula, para cada foto, a posição na sessão, o total da sessão e se é a primeira
function prepararMomentos(imagens: Imagem[]): Momento[] {
  // Quantas fotos tem cada sessão
  const totais = new Map<string, number>()
  for (const img of imagens) {
    const c = chaveSessao(img)
    totais.set(c, (totais.get(c) ?? 0) + 1)
  }

  // Posição de cada foto dentro da sua sessão (imagens já vêm ordenadas por id)
  const contagem = new Map<string, number>()
  return imagens.map((img) => {
    const c = chaveSessao(img)
    const posicao = (contagem.get(c) ?? 0) + 1
    contagem.set(c, posicao)
    return { img, posicao, total: totais.get(c) ?? 1, primeiraDaSessao: posicao === 1 }
  })
}

// Junta fotos e dedicatórias numa única sequência.
// Depois da ÚLTIMA foto de cada sessão entra uma secção só com as dedicatórias dessa sessão.
function construirSequencia(imagens: Imagem[], dedicatorias: Dedicatoria[]): Item[] {
  // Mensagens agrupadas por sessão e ordenadas
  const porSessao = new Map<string, Dedicatoria[]>()
  for (const d of dedicatorias) {
    porSessao.set(d.sessao, [...(porSessao.get(d.sessao) ?? []), d])
  }
  for (const lista of porSessao.values()) lista.sort((a, b) => a.ordem - b.ordem)

  const itens: Item[] = []
  for (const momento of prepararMomentos(imagens)) {
    itens.push({ tipo: 'foto', momento })

    // Última foto da sessão: acrescenta o bloco de dedicatórias (se existirem)
    if (momento.posicao === momento.total) {
      const chave = chaveSessao(momento.img)
      const mensagens = porSessao.get(chave) ?? []
      if (mensagens.length > 0) {
        itens.push({
          tipo: 'dedicatorias',
          chave: `ded-${chave}`,
          textos: mensagens.map((d) => d.texto),
        })
      }
    }
  }
  return itens
}

// Formata a data de publicação (ex.: "22 de novembro de 2026"); vazio se não existir
function formatarData(valor?: string | null): string | null {
  if (!valor) return null
  const d = new Date(valor)
  if (isNaN(d.getTime())) return null
  return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Ícone de coração
function IconeCoracao({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}


 
// ---------------------------------------------------------------------
// Hook: indica quando um elemento entra no ecrã (só dispara uma vez).
// É isto que faz as coisas irem aparecendo à medida que a pessoa desce.
// ---------------------------------------------------------------------
function useRevelar<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [visivel, setVisivel] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) {
          setVisivel(true)
          observer.disconnect() // já apareceu, não precisamos de vigiar mais
        }
      },
      { threshold: 0.25 } // basta 25% do elemento estar visível
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return { ref, visivel }
}

// Envolve qualquer conteúdo e faz fade-in + subida suave quando aparece.
// "atraso" (em ms) permite escalonar elementos que surgem juntos.
function Revelar({
  children,
  atraso = 0,
  className = '',
}: {
  children: ReactNode
  atraso?: number
  className?: string
}) {
  const { ref, visivel } = useRevelar<HTMLDivElement>()

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visivel ? `${atraso}ms` : '0ms' }}
      className={`transition-all duration-1000 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${
        visivel ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}

// Barra fina no topo que mostra o quanto já se desceu na página
function BarraProgresso() {
  const [progresso, setProgresso] = useState(0)

  useEffect(() => {
    const atualizar = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      setProgresso(max > 0 ? (window.scrollY / max) * 100 : 0)
    }
    atualizar()
    window.addEventListener('scroll', atualizar, { passive: true })
    window.addEventListener('resize', atualizar)
    return () => {
      window.removeEventListener('scroll', atualizar)
      window.removeEventListener('resize', atualizar)
    }
  }, [])

  return (
    <div className="fixed inset-x-0 top-0 z-20 h-1">
      <div
        className="h-full bg-gradient-to-r from-rose-500 to-violet-500"
        style={{ width: `${progresso}%` }}
      />
    </div>
  )
}

// Moldura comum: fundo em gradiente + cabeçalho discreto + barra de progresso.
// Fica FORA do componente principal para o React não a recriar a cada render.
function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-100 via-pink-50 to-violet-100">
      <BarraProgresso />
      <header className="sticky top-0 z-10 border-b border-white/60 bg-white/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center px-5 py-3">
          <div className="flex items-center gap-2 text-rose-500">
            <IconeCoracao />
            <span className="bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
              Conexão
            </span>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  )
}

// Ecrã de mensagem simples (carregar, erro, vazio), centrado
function Centrado({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 text-center">
      {children}
    </div>
  )
}

// A foto de um momento, dentro de um quadro estilo anos 80:
// moldura em degradê néon, sombra dura, ligeira inclinação e uma faixa "VHS" por baixo.
// Surge com fade + zoom suave e só descarrega quando visível.
function FotoMomento({ img, posicao, total }: { img: Imagem; posicao: number; total: number }) {
  const { ref, visivel } = useRevelar<HTMLDivElement>()
  // Referência à <img>, usada para detetar fotos já em cache
  const refFoto = useRef<HTMLImageElement>(null)
  // true quando a foto terminou de carregar
  const [carregada, setCarregada] = useState(false)

  const origem = img.url_image?.trim() || PLACEHOLDER

  // Se a foto já estava em cache, o onLoad pode não disparar
  useEffect(() => {
    if (visivel && refFoto.current?.complete) setCarregada(true)
  }, [visivel])

  // Alterna a inclinação do quadro (esquerda / direita) de foto para foto
  const inclinacao = posicao % 2 === 0 ? 'rotate-2' : '-rotate-2'

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visivel ? '700ms' : '0ms' }}
      className={`relative w-full max-w-sm transition-all duration-1000 ease-out motion-reduce:scale-100 motion-reduce:opacity-100 ${inclinacao} ${
        visivel ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
      }`}
    >
      {/* Moldura: degradê néon + sombra dura violeta */}
      <div className="rounded-md bg-gradient-to-br from-fuchsia-500 via-cyan-400 to-yellow-300 p-3 shadow-[10px_10px_0_0_#7c3aed]">
        {/* Foto com contorno branco, como uma passe-partout */}
        <div className="relative aspect-[3/4] overflow-hidden border-4 border-white bg-rose-100">
          <img
            ref={refFoto}
            src={visivel ? origem : undefined}
            alt={img.titulo}
            onLoad={() => setCarregada(true)}
            onError={(e) => {
              const el = e.currentTarget
              el.onerror = null // evita ciclo infinito de erros
              el.src = PLACEHOLDER
            }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
              carregada ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        {/* Faixa estilo VHS / arcade com o número da foto */}
        <div className="mt-3 flex items-center justify-between bg-slate-900 px-3 py-1.5 font-mono text-xs uppercase tracking-widest">
          <span className="text-cyan-300">
            ★ Foto {String(posicao).padStart(2, '0')}/{String(total).padStart(2, '0')}
          </span>
          <span className="text-fuchsia-400">▶ Play</span>
        </div>
      </div>

      {/* Enfeites geométricos nos cantos (estilo Memphis) */}
      <span className="absolute -left-3 -top-3 h-6 w-6 rotate-12 border-2 border-slate-900 bg-yellow-300" />
      <span className="absolute -bottom-3 -right-3 h-7 w-7 rounded-full border-2 border-slate-900 bg-cyan-300" />
      <span className="absolute -right-2 top-8 h-0 w-0 border-x-[10px] border-b-[18px] border-x-transparent border-b-fuchsia-500" />
    </div>
  )
}

// Secção de uma foto: título e descrição em cima, o quadro por baixo.
// Ordem de aparição: título → descrição → foto.
function CartaoFoto({ momento }: { momento: Momento }) {
  const { img, posicao, total } = momento

  return (
    <section className="mx-auto flex min-h-[90vh] max-w-2xl flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="w-full text-center">
        <Revelar>
          <h2 className="bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-4xl font-extrabold leading-tight tracking-tight text-transparent sm:text-5xl">
            {img.titulo}
          </h2>
        </Revelar>

        {/* Descrição da foto (só aparece se existir) */}
        {img.descricao?.trim() && (
          <Revelar atraso={300}>
            <p className="mt-6 whitespace-pre-line text-xl italic leading-relaxed text-slate-700 sm:text-2xl">
              {img.descricao.trim()}
            </p>
          </Revelar>
        )}
      </div>

      {/* Foto dentro do quadro anos 80 */}
      <FotoMomento img={img} posicao={posicao} total={total} />
    </section>
  )
}

// Secção só de dedicatórias, no fim da sessão das imagens.
// Cada mensagem aparece à sua vez, e cada linha do texto também.
function CartaoDedicatorias({ textos }: { textos: string[] }) {
  return (
    <section className="mx-auto max-w-2xl px-6 py-24 text-center">
      {/* Título da secção */}
      <Revelar>
        <IconeCoracao className="mx-auto h-12 w-12 text-rose-400" />
        <h2 className="mt-4 bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl">
          Dedicatórias
        </h2>
      </Revelar>

      {/* As mensagens, uma a seguir à outra, separadas por um pequeno coração */}
      <div className="mt-16 space-y-16">
        {textos.map((texto, i) => {
          // Separa o texto em parágrafos (uma linha por parágrafo, ignorando vazias)
          const paragrafos = texto.split('\n').filter((p) => p.trim())

          return (
            <div key={i}>
              {i > 0 && (
                <Revelar className="mb-16 flex justify-center text-rose-300">
                  <IconeCoracao className="h-6 w-6" />
                </Revelar>
              )}
              <div className="space-y-5">
                {paragrafos.map((p, j) => (
                  <Revelar key={j} atraso={j * 250}>
                    <p className="text-2xl italic leading-relaxed text-slate-700 sm:text-3xl">
                      {p}
                    </p>
                  </Revelar>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// Separador entre sessões diferentes (um coração a meio do ecrã)
function Separador() {
  return (
    <Revelar className="flex justify-center py-10 text-rose-300">
      <IconeCoracao className="h-8 w-8" />
    </Revelar>
  )
}

// Data de publicação da sessão (só aparece se a tabela tiver created_at)
function DataSessao({ data }: { data: string }) {
  return (
    <Revelar className="px-6 pt-10 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-rose-400">
        {data}
      </p>
    </Revelar>
  )
}

export default function GaleriaSessoes() {
  // Fotos vindas do Supabase, por ordem de publicação
  const [imagens, setImagens] = useState<Imagem[]>([])
  // Mensagens dedicadas vindas do Supabase
  const [dedicatorias, setDedicatorias] = useState<Dedicatoria[]>([])
  // Controla o ecrã de carregamento
  const [loading, setLoading] = useState(true)
  // Mensagem de erro (null quando está tudo bem)
  const [erro, setErro] = useState<string | null>(null)
  // controla a abertura do presente
  const [aberto, setAberto] = useState(false)

  // Vai buscar os dados uma única vez, quando o componente aparece.
  // Se o endereço tiver ?sessao=..., mostra apenas essa sessão
  // (útil para o link do QR Code); caso contrário mostra todas.
  const [params] = useSearchParams()
const conta = params.get('conta')
const sessao = params.get('sessao')

useEffect(() => {
  const fetchDados = async () => {
    setLoading(true)
    setErro(null)

    if (!conta) {
      setErro('Link incompleto: falta a identificação da conta.')
      setLoading(false)
      return
    }

    const filtros = { p_conta: conta, p_sessao: sessao }
    const [fotos, mensagens] = await Promise.all([
      supabase.rpc('fotos_da_conta', filtros),
      supabase.rpc('dedicatorias_da_conta', filtros),
    ])

    if (fotos.error) setErro(fotos.error.message)
    else setImagens((fotos.data ?? []) as Imagem[])

    if (mensagens.error) console.warn('Mensagens indisponíveis:', mensagens.error.message)
    else setDedicatorias((mensagens.data ?? []) as Dedicatoria[])

    setLoading(false)
  }
  fetchDados()
}, [conta, sessao])

  // ---------- Estado: a carregar ----------
  if (loading) {
    return (
      <Moldura>
        <Centrado>
          <IconeCoracao className="h-12 w-12 animate-pulse text-rose-400" />
        </Centrado>
      </Moldura>
    )
  }

  // ---------- Estado: erro ----------
  if (erro) {
    return (
      <Moldura>
        <Centrado>
          <p className="text-4xl">💔</p>
          <h2 className="mt-3 text-xl font-bold text-slate-800">
            Ups, algo correu mal
          </h2>
          <p className="mt-2 text-sm text-slate-500">{erro}</p>
        </Centrado>
      </Moldura>
    )
  }

  // ---------- Estado: sem momentos ----------
  if (imagens.length === 0) {
    return (
      <Moldura>
        <Centrado>
          <p className="text-4xl">✨</p>
          <h2 className="mt-3 text-xl font-bold text-slate-800">
            Ainda não há momentos
          </h2>
          <p className="mt-2 text-sm text-slate-500">Volte mais tarde.</p>
        </Centrado>
      </Moldura>
    )
  }
 if (!aberto) {
  return (
    <TelaBoasVindas
      onAbrir={() => {
        window.scrollTo(0, 0) // começa a história pelo topo
        setAberto(true)
      }}
    />
  )
}
  // Fotos e dedicatórias numa só sequência
  const itens = construirSequencia(imagens, dedicatorias)

  // ---------- Estado normal: história que se vai revelando ao descer ----------
  return (
    <Moldura>
      {/* Abertura: ocupa o ecrã todo e convida a descer */}
      <section className="flex min-h-[85vh] max-w-screen flex-col items-center justify-center px-6 text-center">
        <IconeCoracao className="h-14 w-14 animate-pulse text-rose-400" />
        <h1 className="mt-6 max-w-2xl bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-4xl font-extrabold leading-tight text-transparent sm:text-6xl">
          Esses são os momentos que guardamos com carinho
        </h1>
        <p className="mt-6 animate-bounce text-sm font-semibold text-rose-400">
          Deslize para baixo ↓
        </p>
      </section>

      {/* Fotos e, no fim de cada sessão, as dedicatórias */}
      <div className="mx-auto max-w-screen">
        {itens.map((item, i) => {
          // Dedicatórias: secção própria no fim da sessão
          if (item.tipo === 'dedicatorias') {
            return (
              <div key={item.chave} className="max-w-full break-words">
                <CartaoDedicatorias textos={item.textos} />
              </div>
            )
          }

          // Foto: no início de cada sessão aparece o separador (exceto na primeira) e a data
          const { momento } = item
          const data = momento.primeiraDaSessao ? formatarData(momento.img.created_at) : null

          return (
            <div key={`foto-${momento.img.id}`} className="max-w-full break-words">
              {momento.primeiraDaSessao && i > 0 && <Separador />}
              {data && <DataSessao data={data} />}
              <CartaoFoto momento={momento} />
            </div>
          )
        })}
      </div>

      {/* Fecho */}
      <section className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <Revelar atraso={200}>
          <div className="mx-auto mt-6 h-full w-fit rounded-sm ">
            <IconeCoracao className="mx-auto h-12 w-12 text-rose-400" />
            <p className="mt-4 text-2xl font-bold text-gradient-to-r from-rose-500 to-violet-500">
              Obrigado por chegar até aqui amor ♥
            </p>
          </div>
        </Revelar>
      </section>
      <AvaliacaoEstrelas/> 
    </Moldura>
  )
}