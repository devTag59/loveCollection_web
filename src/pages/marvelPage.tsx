import { useEffect, useRef, useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import { supabase } from '../../supabaseClient'
import { useSearchParams } from 'react-router'
import AvaliacaoEstrelas from '../components/AvaliacaoEstrelas'

// =====================================================================
// TIPOS (os mesmos da outra galeria: usam as mesmas tabelas)
// =====================================================================

// Estrutura de cada registo da tabela "galeria" (só fotos)
type Imagem = {
  id: number
  titulo: string
  descricao?: string | null // descrição própria da foto
  url_image?: string
  sessao?: string | null // identificador comum a tudo o que foi publicado junto
  created_at?: string | null // data de publicação (se a tabela tiver esta coluna)
}

// Estrutura de cada registo da tabela "dedicatorias"
type Dedicatoria = {
  id: number
  sessao: string
  ordem: number // 1, 2, 3
  texto: string
}

// Uma foto já com a informação da sua posição dentro da sessão
type Momento = {
  img: Imagem
  posicao: number
  total: number
  primeiraDaSessao: boolean
}

// A página é uma sequência de fotos e, no fim de cada sessão, o bloco de dedicatórias
type Item =
  | { tipo: 'foto'; momento: Momento }
  | { tipo: 'dedicatorias'; chave: string; textos: string[] }

// Uma frase com o nome de quem a "diz" (frases originais, à maneira do personagem)
type Frase = { texto: string; autor: string }

// =====================================================================
// CONSTANTES DE ESTILO E TEXTOS
// =====================================================================

// Frases que encabeçam cada dedicatória (voltam ao início se houver mais mensagens)
const FRASES_DEDICATORIAS: Frase[] = [
  { texto: 'Até o Thanos precisava de seis jóias; eu só preciso de ti.', autor: 'Thanos' },
  { texto: 'Se o mundo acabasse como em Endgame, era a ti que eu voltava.', autor: 'Tony Stark' },
  { texto: 'Vi catorze milhões de futuros... e em todos eu te escolhia.', autor: 'Doutor Estranho' },
  { texto: 'Mesmo na escuridão do Reino Quântico, o meu coração encontrava o teu.', autor: 'Scott Lang' },
  { texto: 'Wakanda para sempre... e eu para sempre contigo.', autor: "T'Challa" },
]

// Frases da faixa entre as fotos, uma de cada vez
const FRASES_FAIXA: Frase[] = [
  { texto: 'Há heróis que vivem na luz; o nosso amor vive na sombra e não morre!', autor: 'Viúva Negra' },
  { texto: 'Perdi tudo, mas nunca a vontade de voltar para quem amo.', autor: 'Peter Parker' },
  { texto: 'Nem o Blip me apagou de ti!', autor: 'Sam Wilson' },
  { texto: 'Dobrava a realidade inteira por ti.', autor: 'Feiticeira Escarlate' },
  { texto: 'Entre a noite e a tempestade, escolho sempre o teu abraço.', autor: 'Thor' },
  { texto: 'Protejo o nosso reino como protejo o teu coração.', autor: "T'Challa" },
]

// Palavras de "ação" que aparecem nas explosões das fotos
const ONOMATOPEIAS = ['CRASH!', 'BOOM!', 'GRRR!', 'SNIKT!', 'AMOR!']

// Pontinhos de impressão de banda desenhada, agora em violeta suave
const MEIO_TOM: CSSProperties = {
  backgroundImage: 'radial-gradient(rgba(167,139,250,0.12) 1.6px, transparent 1.6px)',
  backgroundSize: '14px 14px',
}

// Contorno violeta fino + brilho: transforma o desenho numa "figurinha" com aura
const FILTRO_FIGURINHA =
  'drop-shadow(2px 0 0 #a78bfa) drop-shadow(-2px 0 0 #a78bfa) drop-shadow(0 2px 0 #a78bfa) drop-shadow(0 -2px 0 #a78bfa) drop-shadow(0 0 18px rgba(139,92,246,0.55))'

// Número de brasas a subir no fundo
const NUM_BRASAS = 28

// Tipo de letra + todas as animações CSS da página
const ESTILOS = `
@import url('https://fonts.googleapis.com/css2?family=Bangers&display=swap');
.fonte-comic { font-family: 'Bangers', Impact, 'Arial Black', sans-serif; letter-spacing: 0.05em; }

/* Heróis a flutuar */
@keyframes flutuar {
  0%, 100% { transform: translateY(0) rotate(-2deg); }
  50% { transform: translateY(-14px) rotate(2deg); }
}
.flutuar { animation: flutuar 3.2s ease-in-out infinite; }

/* Aura que pulsa atrás de cada herói */
@keyframes pulsar {
  0%, 100% { opacity: 0.45; transform: scale(0.92); }
  50% { opacity: 0.95; transform: scale(1.08); }
}
.aura { animation: pulsar 2.8s ease-in-out infinite; }

/* Anel de energia a rodar */
@keyframes girar { to { transform: rotate(360deg); } }
.anel { animation: girar 9s linear infinite; }

/* Pestanejar (os olhos fecham rapidamente de tempos a tempos) */
@keyframes piscar {
  0%, 90%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.1); }
}
.olho { transform-box: fill-box; transform-origin: center; animation: piscar 4.5s infinite; }

/* Capa a ondular */
@keyframes ondular {
  0%, 100% { transform: skewX(0deg); }
  50% { transform: skewX(-5deg); }
}
.capa { transform-box: fill-box; transform-origin: 50% 0; animation: ondular 2.4s ease-in-out infinite; }

/* Punho erguido a "bombear" */
@keyframes punho {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}
.punho { animation: punho 1.2s ease-in-out infinite; }

/* Brasas a subir no fundo da página */
@keyframes subir {
  0% { transform: translateY(0) translateX(0); opacity: 0; }
  10% { opacity: 0.9; }
  100% { transform: translateY(-110vh) translateX(var(--deriva)); opacity: 0; }
}
.brasa { animation: subir linear infinite; }

/* Brilho do título */
@keyframes brilho {
  0%, 100% { text-shadow: 4px 4px 0 #6d28d9, 0 0 14px rgba(167,139,250,0.35); }
  50% { text-shadow: 4px 4px 0 #6d28d9, 0 0 30px rgba(167,139,250,0.9); }
}
.titulo-brilho { animation: brilho 3s ease-in-out infinite; }

/* Quem tem "reduzir movimento" ligado não vê nenhuma destas animações */
@media (prefers-reduced-motion: reduce) {
  .flutuar, .aura, .anel, .olho, .capa, .punho, .brasa, .titulo-brilho { animation: none; }
}
`

// Imagem de substituição embutida, não depende de servidores externos
const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="533">
       <rect width="100%" height="100%" fill="#1f1633"/>
       <text x="50%" y="50%" text-anchor="middle" fill="#c4b5fd" font-size="26" font-family="Impact, sans-serif">SEM FOTO</text>
     </svg>`
  )

// =====================================================================
// FUNÇÕES DE DADOS
// =====================================================================

// Chave da sessão (linhas antigas, sem sessão, contam como sessões isoladas)
const chaveSessao = (img: Imagem) => img.sessao ?? `solo-${img.id}`

// Calcula, para cada foto, a posição na sessão, o total da sessão e se é a primeira
function prepararMomentos(imagens: Imagem[]): Momento[] {
  const totais = new Map<string, number>()
  for (const img of imagens) {
    const c = chaveSessao(img)
    totais.set(c, (totais.get(c) ?? 0) + 1)
  }

  const contagem = new Map<string, number>()
  return imagens.map((img) => {
    const c = chaveSessao(img)
    const posicao = (contagem.get(c) ?? 0) + 1
    contagem.set(c, posicao)
    return { img, posicao, total: totais.get(c) ?? 1, primeiraDaSessao: posicao === 1 }
  })
}


// Junta fotos e dedicatórias: depois da ÚLTIMA foto de cada sessão
// entra uma secção só com as dedicatórias dessa sessão.
function construirSequencia(imagens: Imagem[], dedicatorias: Dedicatoria[]): Item[] {
  const porSessao = new Map<string, Dedicatoria[]>()
  for (const d of dedicatorias) {
    porSessao.set(d.sessao, [...(porSessao.get(d.sessao) ?? []), d])
  }
  for (const lista of porSessao.values()) lista.sort((a, b) => a.ordem - b.ordem)

  const itens: Item[] = []
  for (const momento of prepararMomentos(imagens)) {
    itens.push({ tipo: 'foto', momento })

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

// =====================================================================
// HOOKS E ANIMAÇÕES
// =====================================================================

// Indica quando um elemento entra no ecrã (só dispara uma vez)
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
          observer.disconnect()
        }
      },
      { threshold: 0.25 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return { ref, visivel }
}

// Fade-in + subida suave quando o conteúdo aparece; "atraso" escalona elementos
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

// =====================================================================
// FUNDO ANIMADO: BRASAS A SUBIR
// =====================================================================

// Cada brasa tem posição, tamanho e velocidade calculados a partir do índice
// (sem Math.random, para o resultado ser sempre igual entre renders).
function Brasas() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {Array.from({ length: NUM_BRASAS }, (_, i) => {
        const tamanho = 3 + ((i * 7) % 5) // 3 a 7 px
        const estilo = {
          left: `${(i * 37) % 100}%`,
          bottom: '-10px',
          width: tamanho,
          height: tamanho,
          animationDuration: `${9 + ((i * 3) % 9)}s`,
          animationDelay: `-${(i * 1.7) % 12}s`,
          background: i % 3 === 0 ? '#f87171' : '#a78bfa',
          boxShadow: `0 0 ${tamanho * 3}px ${i % 3 === 0 ? '#ef4444' : '#8b5cf6'}`,
          '--deriva': `${((i % 5) - 2) * 40}px`,
        } as CSSProperties
        return <span key={i} className="brasa absolute rounded-full" style={estilo} />
      })}
    </div>
  )
}

// =====================================================================
// PEÇAS VISUAIS DE BANDA DESENHADA
// =====================================================================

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

// Explosão em estrela (fundo das palavras de ação e dos títulos).
// O tamanho vem do className; o desenho estica para caber.
function Explosao({
  children,
  className = '',
  cor = '#6d28d9',
}: {
  children?: ReactNode
  className?: string
  cor?: string
}) {
  // 24 pontas alternando entre raio grande e pequeno
  const pontos = Array.from({ length: 24 }, (_, i) => {
    const angulo = (Math.PI * 2 * i) / 24
    const raio = i % 2 === 0 ? 48 : 35
    return `${50 + raio * Math.cos(angulo)},${50 + raio * Math.sin(angulo)}`
  }).join(' ')

  return (
    <div className={`relative ${className}`}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full drop-shadow-[0_0_14px_rgba(139,92,246,0.6)]"
        aria-hidden
      >
        <polygon
          points={pontos}
          fill={cor}
          stroke="#a78bfa"
          strokeWidth={3}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative flex h-full w-full items-center justify-center text-center">
        {children}
      </div>
    </div>
  )
}

// Balão de fala; a "cauda" indica para onde aponta
function Balao({
  children,
  cauda = 'baixo',
}: {
  children: ReactNode
  cauda?: 'baixo' | 'esquerda' | 'direita'
}) {
  return (
    <div className="relative rounded-[2rem] border-4 border-violet-400 bg-zinc-900 px-6 py-5 text-zinc-100 shadow-[6px_6px_0_0_#5b21b6]">
      {children}

      {cauda === 'baixo' && (
        <span className="absolute -bottom-4 left-12 h-6 w-6 rotate-45 border-b-4 border-r-4 border-violet-400 bg-zinc-900" />
      )}

      {/* Nos ecrãs pequenos a figurinha fica em cima, por isso a cauda aponta para cima */}
      {cauda !== 'baixo' && (
        <span className="absolute -top-4 left-1/2 h-6 w-6 -translate-x-1/2 rotate-45 border-l-4 border-t-4 border-violet-400 bg-zinc-900 md:hidden" />
      )}
      {cauda === 'esquerda' && (
        <span className="absolute -left-4 top-10 hidden h-6 w-6 rotate-45 border-b-4 border-l-4 border-violet-400 bg-zinc-900 md:block" />
      )}
      {cauda === 'direita' && (
        <span className="absolute -right-4 top-10 hidden h-6 w-6 rotate-45 border-r-4 border-t-4 border-violet-400 bg-zinc-900 md:block" />
      )}
    </div>
  )
}

// Caixa de legenda violeta, como nas bandas desenhadas
function Legenda({ children }: { children: ReactNode }) {
  return (
    <div className="inline-block -rotate-1 border-4 border-violet-300 bg-violet-700 px-5 py-1 text-white shadow-[5px_5px_0_0_#5b21b6]">
      {children}
    </div>
  )
}

// Etiqueta com o nome de quem "diz" a frase (círculo com a inicial + nome)
function Autor({ nome }: { nome: string }) {
  return (
    <span className="fonte-comic mt-2 inline-flex items-center gap-2 text-lg text-amber-300">
      <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-amber-300 bg-black text-base">
        {nome.charAt(0)}
      </span>
      — {nome}
    </span>
  )
}

// ---------------------------------------------------------------------
// Figurinhas de super-heróis (personagens ORIGINAIS, desenhados aqui).
// Cada variante muda cores, tom de pele, penteado e emblema.
// ---------------------------------------------------------------------
const HEROIS = [
  { pele: '#fde0c5', cabelo: '#7c2d12', traje: '#7c3aed', capa: '#a1a1aa', acento: '#18181b', emblema: 'coracao' },
  { pele: '#c68642', cabelo: '#111827', traje: '#3f3f46', capa: '#6d28d9', acento: '#d4d4d8', emblema: 'raio' },
  { pele: '#8d5524', cabelo: '#d4af37', traje: '#4c1d95', capa: '#27272a', acento: '#d4af37', emblema: 'losango' },
] as const

// Caminho do coração (o mesmo ícone, reaproveitado dentro do desenho)
const CAMINHO_CORACAO =
  'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z'

function Heroi({ variante, className = '' }: { variante: number; className?: string }) {
  const h = HEROIS[variante % HEROIS.length]

  return (
    <svg
      viewBox="0 0 130 160"
      className={className || 'h-44 w-36 sm:h-52 sm:w-44'}
      style={{ filter: FILTRO_FIGURINHA }}
      aria-hidden
    >
      {/* Capa (com animação de ondular) */}
      <path
        className="capa"
        d="M32 58 Q8 115 20 150 L110 150 Q122 115 98 58 Z"
        fill={h.capa}
        stroke="#000"
        strokeWidth={4}
        strokeLinejoin="round"
      />

      {/* Pernas e botas */}
      <rect x="42" y="100" width="20" height="46" rx="8" fill={h.traje} stroke="#000" strokeWidth={4} />
      <rect x="68" y="100" width="20" height="46" rx="8" fill={h.traje} stroke="#000" strokeWidth={4} />
      <rect x="40" y="132" width="24" height="16" rx="6" fill={h.acento} stroke="#000" strokeWidth={4} />
      <rect x="66" y="132" width="24" height="16" rx="6" fill={h.acento} stroke="#000" strokeWidth={4} />

      {/* Braço direito na anca (contorno preto por baixo, cor do fato por cima) */}
      <path d="M90 68 L108 88 L92 100" fill="none" stroke="#000" strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M90 68 L108 88 L92 100" fill="none" stroke={h.traje} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />

      {/* Tronco e cinto */}
      <rect x="40" y="58" width="50" height="52" rx="14" fill={h.traje} stroke="#000" strokeWidth={4} />
      <rect x="40" y="98" width="50" height="9" fill={h.acento} stroke="#000" strokeWidth={3} />

      {/* Emblema no peito */}
      {h.emblema === 'coracao' && (
        <path transform="translate(53 66)" d={CAMINHO_CORACAO} fill="#fff" stroke="#000" strokeWidth={1.5} />
      )}
      {h.emblema === 'raio' && (
        <polygon points="65,65 54,82 62,82 58,96 76,76 66,76" fill="#c4b5fd" stroke="#000" strokeWidth={2} strokeLinejoin="round" />
      )}
      {h.emblema === 'losango' && (
        <>
          <path d="M65 65 L81 80 L65 95 L49 80 Z" fill="#fff" stroke="#000" strokeWidth={2.5} strokeLinejoin="round" />
          <path transform="translate(58 73) scale(0.58)" d={CAMINHO_CORACAO} fill={h.traje} stroke="#000" strokeWidth={2} />
        </>
      )}

      {/* Braço esquerdo erguido, com o punho (o punho "bombeia") */}
      <path d="M44 68 L20 44" fill="none" stroke="#000" strokeWidth={18} strokeLinecap="round" />
      <path d="M44 68 L20 44" fill="none" stroke={h.traje} strokeWidth={10} strokeLinecap="round" />
      <circle className="punho" cx="18" cy="40" r="10" fill={h.acento} stroke="#000" strokeWidth={4} />

      {/* Cabeça, penteado, máscara, olhos (que pestanejam) e sorriso */}
      <circle cx="65" cy="36" r="24" fill={h.pele} stroke="#000" strokeWidth={4} />
      <path d="M41 30 Q40 8 65 9 Q90 8 89 30 Q65 18 41 30 Z" fill={h.cabelo} stroke="#000" strokeWidth={3} strokeLinejoin="round" />
      <path d="M42 31 Q65 23 88 31 L86 45 Q65 37 44 45 Z" fill={h.acento} stroke="#000" strokeWidth={3} strokeLinejoin="round" />
      <ellipse className="olho" cx="55" cy="37" rx="5" ry="3.5" fill="#fff" />
      <ellipse className="olho" cx="75" cy="37" rx="5" ry="3.5" fill="#fff" />
      <path d="M55 51 Q65 59 75 51" fill="none" stroke="#000" strokeWidth={3} strokeLinecap="round" />
    </svg>
  )
}

// Herói com aura a pulsar e anel de energia a rodar por trás
function HeroiAnimado({ variante, className = '' }: { variante: number; className?: string }) {
  return (
    <div className="relative flex items-center justify-center">
      {/* Aura: brilho circular que pulsa */}
      <div
        className="aura absolute inset-0 -z-0 rounded-full blur-2xl"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.7), transparent 65%)' }}
      />
      {/* Anel de energia tracejado a rodar */}
      <div className="anel absolute inset-[-8%] rounded-full border-2 border-dashed border-violet-400/40" />
      <div className="relative">
        <Heroi variante={variante} className={className} />
      </div>
    </div>
  )
}

// Contador animado do "nível de amor": sobe até mil milhões quando aparece no ecrã
function ContadorAmor() {
  const { ref, visivel } = useRevelar<HTMLDivElement>()
  const [valor, setValor] = useState(0)

  useEffect(() => {
    if (!visivel) return

    const alvo = 1000000000
    const duracao = 2500 // milissegundos
    const inicio = performance.now()
    let quadro = 0

    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao)
      const suave = 1 - Math.pow(1 - t, 3) // começa rápido e abranda no fim
      setValor(Math.round(alvo * suave))
      if (t < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)

    return () => cancelAnimationFrame(quadro)
  }, [visivel])

  return (
    <div
      ref={ref}
      className="mx-auto w-fit max-w-full rotate-1 border-[5px] border-violet-400 bg-zinc-900 px-6 py-4 text-center text-zinc-100 shadow-[8px_8px_0_0_#5b21b6]"
    >
      <p className="fonte-comic text-xl uppercase text-violet-400">Nível de amor</p>
      <p className="fonte-comic text-4xl tabular-nums sm:text-6xl">
        {valor.toLocaleString('pt-PT')}
      </p>
      {/* Barra de energia */}
      <div className="mt-2 h-5 border-4 border-violet-400 bg-zinc-800">
        <div
          className="h-full bg-gradient-to-r from-violet-600 to-red-500"
          style={{ width: `${(valor / 1000000000) * 100}%` }}
        />
      </div>
      <p className="fonte-comic mt-2 text-2xl">Amo-te mil milhões de vezes!</p>
    </div>
  )
}

// Barra de progresso no topo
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
    <div className="fixed inset-x-0 top-0 z-50 h-2 bg-zinc-900">
      <div
        className="h-full bg-gradient-to-r from-violet-500 to-red-500"
        style={{ width: `${progresso}%` }}
      />
    </div>
  )
}

// Moldura comum: fundo escuro com pontinhos + brasas + cabeçalho.
// Fica FORA do componente principal para o React não a recriar a cada render.
// Camadas (z-index): brasas 0 → vinheta 5 → conteúdo 10 → cabeçalho 30 → barra 50.
function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0a0a12] text-zinc-100" style={MEIO_TOM}>
      <style>{ESTILOS}</style>
      <Brasas />

      {/* Vinheta: escurece as bordas do ecrã (não bloqueia cliques) */}
      <div
        className="pointer-events-none fixed inset-0 z-[5]"
        style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.7) 100%)' }}
      />

      <BarraProgresso />
      <header className="sticky top-0 z-30 border-b-4 border-violet-600 bg-black/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-2">
          <div className="flex items-center gap-2 text-violet-500">
            <IconeCoracao />
            <span className="fonte-comic text-3xl text-zinc-200">Conexão</span>
          </div>
          <span className="fonte-comic rotate-2 border-2 border-violet-300 bg-violet-600 px-3 py-0.5 text-lg text-white">
            ★ Edição especial
          </span>
        </div>
      </header>
      <main className="relative z-10">{children}</main>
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

// =====================================================================
// PAINÉIS DE FOTOS
// =====================================================================

// A foto dentro de um painel de banda desenhada: contorno grosso, sombra dura,
// pontinhos de impressão e uma explosão com palavra de ação.
function FotoPainel({ img, posicao, total }: { img: Imagem; posicao: number; total: number }) {
  const { ref, visivel } = useRevelar<HTMLDivElement>()
  const refFoto = useRef<HTMLImageElement>(null)
  const [carregada, setCarregada] = useState(false)

  const origem = img.url_image?.trim() || PLACEHOLDER
  const inclinacao = posicao % 2 === 0 ? 'rotate-1' : '-rotate-1'
  const palavra = ONOMATOPEIAS[(posicao - 1) % ONOMATOPEIAS.length]

  // Se a foto já estava em cache, o onLoad pode não disparar
  useEffect(() => {
    if (visivel && refFoto.current?.complete) setCarregada(true)
  }, [visivel])

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visivel ? '700ms' : '0ms' }}
      className={`relative w-full max-w-sm transition-all duration-1000 ease-out motion-reduce:scale-100 motion-reduce:opacity-100 ${inclinacao} ${
        visivel ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
      }`}
    >
      <div className="border-[6px] border-violet-500 bg-zinc-900 p-2 shadow-[10px_10px_0_0_#5b21b6,0_0_40px_rgba(139,92,246,0.35)]">
        <div
          className="relative aspect-[3/4] overflow-hidden border-4 border-violet-400 bg-violet-950"
          style={MEIO_TOM}
        >
          <img
            ref={refFoto}
            src={visivel ? origem : undefined}
            alt={img.titulo}
            onLoad={() => setCarregada(true)}
            onError={(e) => {
              const el = e.currentTarget
              el.onerror = null
              el.src = PLACEHOLDER
            }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
              carregada ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        {/* Rodapé do painel */}
        <div className="fonte-comic mt-2 flex items-center justify-between bg-black px-3 py-1 text-lg">
          <span className="text-zinc-300">
            Painel {posicao}/{total}
          </span>
          <span className="text-violet-400">♥ Amor ♥</span>
        </div>
      </div>

      {/* Explosão com a palavra de ação */}
      <Explosao className="absolute -right-5 -top-9 h-24 w-24 rotate-12" cor="#6d28d9">
        <span className="fonte-comic text-xl text-white [text-shadow:2px_2px_0_#000]">{palavra}</span>
      </Explosao>
    </div>
  )
}

// Secção de uma foto: legenda com o título, balão com a descrição e o painel por baixo.
// Ordem de aparição: título → descrição → foto.
function CartaoFoto({ momento }: { momento: Momento }) {
  const { img, posicao, total } = momento

  return (
    <section className="mx-auto flex min-h-[90vh] max-w-2xl flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="w-full text-center">
        <Revelar>
          <Legenda>
            <h2 className="fonte-comic text-4xl uppercase leading-tight sm:text-5xl">{img.titulo}</h2>
          </Legenda>
        </Revelar>

        {/* Descrição da foto num balão de fala */}
        {img.descricao?.trim() && (
          <Revelar atraso={300} className="mt-8 text-left">
            <Balao cauda="baixo">
              <p className="whitespace-pre-line text-xl font-semibold leading-snug sm:text-2xl">
                {img.descricao.trim()}
              </p>
            </Balao>
          </Revelar>
        )}
      </div>

      <FotoPainel img={img} posicao={posicao} total={total} />
    </section>
  )
}

// =====================================================================
// SECÇÃO DAS DEDICATÓRIAS (cada uma com a sua figurinha de herói)
// =====================================================================

// Uma dedicatória: herói animado + frase (com autor) + mensagem num balão
function MensagemHeroi({ texto, indice }: { texto: string; indice: number }) {
  const frase = FRASES_DEDICATORIAS[indice % FRASES_DEDICATORIAS.length]
  const invertido = indice % 2 === 1
  // Separa o texto em parágrafos (uma linha por parágrafo, ignorando vazias)
  const paragrafos = texto.split('\n').filter((p) => p.trim())
  // Enfeites à volta da figurinha (mudam de herói para herói)
  const enfeites = [['💖', '⭐', '💥'], ['⚡', '💖', '✨'], ['💥', '💖', '⭐']][indice % 3]

  return (
    <div
      className={`flex flex-col items-center gap-10 md:gap-12 ${
        invertido ? 'md:flex-row-reverse' : 'md:flex-row'
      }`}
    >
      {/* Figurinha do herói */}
      <Revelar className="shrink-0">
        <div className="flutuar relative">
          <HeroiAnimado variante={indice} />
          <span className="absolute -right-4 top-2 text-3xl">{enfeites[0]}</span>
          <span className="absolute -left-4 top-24 text-2xl">{enfeites[1]}</span>
          <span className="absolute -right-2 bottom-4 text-3xl">{enfeites[2]}</span>
        </div>
      </Revelar>

      {/* Frase com o autor + mensagem */}
      <div className="w-full flex-1 text-center md:text-left">
        <Revelar>
          <div className="inline-block">
            <div className="-rotate-2 border-4 border-violet-300 bg-violet-700 px-4 py-2 shadow-[5px_5px_0_0_#5b21b6]">
              <p className="fonte-comic text-2xl text-white [text-shadow:2px_2px_0_#000] md:text-3xl">
                {frase.texto}
              </p>
            </div>
            <Autor nome={frase.autor} />
          </div>
        </Revelar>

        <Revelar atraso={300} className="mt-8 text-left">
          <Balao cauda={invertido ? 'direita' : 'esquerda'}>
            <div className="space-y-4">
              {paragrafos.map((p, j) => (
                <p key={j} className="text-xl font-semibold leading-snug sm:text-2xl">
                  {p}
                </p>
              ))}
            </div>
          </Balao>
        </Revelar>
      </div>
    </div>
  )
}

// Secção só de dedicatórias, no fim da sessão das imagens
function CartaoDedicatorias({ textos }: { textos: string[] }) {
  return (
    <section className="mx-auto max-w-4xl px-6 py-24">
      {/* Título da secção numa explosão */}
      <Revelar className="text-center">
        <Explosao className="mx-auto h-40 w-full max-w-md" cor="#6d28d9">
          <h2 className="fonte-comic text-4xl text-white [text-shadow:3px_3px_0_#000] sm:text-6xl">
            Dedicatórias
          </h2>
        </Explosao>
      </Revelar>

      {/* As mensagens, uma a seguir à outra */}
      <div className="mt-20 space-y-24">
        {textos.map((texto, i) => (
          <MensagemHeroi key={i} texto={texto} indice={i} />
        ))}
      </div>
    </section>
  )
}

// =====================================================================
// SEPARADORES E DATA
// =====================================================================

// Faixa escura inclinada com uma frase e o seu autor, entre uma foto e a seguinte
function FraseAmor({ indice }: { indice: number }) {
  const frase = FRASES_FAIXA[indice % FRASES_FAIXA.length]

  return (
    <Revelar className="px-4 py-12">
      <div className="mx-auto max-w-4xl -rotate-1 border-y-4 border-violet-500 bg-black/90 px-6 py-5 text-center shadow-[0_0_40px_rgba(139,92,246,0.3)]">
        <p className="fonte-comic text-2xl text-zinc-100 sm:text-4xl">
          <span className="text-red-500">♥</span> {frase.texto} <span className="text-red-500">♥</span>
        </p>
        <Autor nome={frase.autor} />
      </div>
    </Revelar>
  )
}

// Separador entre sessões diferentes
function Separador() {
  return (
    <Revelar className="fonte-comic py-10 text-center text-5xl text-violet-400">♥ ★ ♥</Revelar>
  )
}

// Data de publicação da sessão (só aparece se a tabela tiver created_at)
function DataSessao({ data }: { data: string }) {
  return (
    <Revelar className="px-6 pt-10 text-center">
      <span className="fonte-comic inline-block rotate-1 border-4 border-violet-400 bg-zinc-900 px-4 py-1 text-xl uppercase text-zinc-100 shadow-[4px_4px_0_0_#5b21b6]">
        {data}
      </span>
    </Revelar>
  )
}

// =====================================================================
// PÁGINA
// =====================================================================

export default function GaleriaHerois() {
  const [imagens, setImagens] = useState<Imagem[]>([])
  const [dedicatorias, setDedicatorias] = useState<Dedicatoria[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  // Vai buscar os dados uma única vez. Com ?sessao=... mostra só essa sessão
  // (é o que o link do QR Code usa); sem isso mostra todas.
    // Lê do link a conta e, opcionalmente, a sessão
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
          <Explosao className="h-40 w-40" cor="#6d28d9">
            <span className="fonte-comic animate-pulse text-3xl text-white [text-shadow:2px_2px_0_#000]">
              A carregar...
            </span>
          </Explosao>
        </Centrado>
      </Moldura>
    )
  }

  // ---------- Estado: erro ----------
  if (erro) {
    return (
      <Moldura>
        <Centrado>
          <div className="border-4 border-violet-400 bg-zinc-900 p-8 text-zinc-100 shadow-[8px_8px_0_0_#5b21b6]">
            <p className="text-4xl">💔</p>
            <h2 className="fonte-comic mt-3 text-3xl">Ups, algo correu mal</h2>
            <p className="mt-2 text-sm">{erro}</p>
          </div>
        </Centrado>
      </Moldura>
    )
  }

  // ---------- Estado: sem momentos ----------
  if (imagens.length === 0) {
    return (
      <Moldura>
        <Centrado>
          <div className="border-4 border-violet-400 bg-zinc-900 p-8 text-zinc-100 shadow-[8px_8px_0_0_#5b21b6]">
            <p className="text-4xl">✨</p>
            <h2 className="fonte-comic mt-3 text-3xl">Ainda não há momentos</h2>
            <p className="mt-2 text-sm">Volte mais tarde.</p>
          </div>
        </Centrado>
      </Moldura>
    )
  }

  const itens = construirSequencia(imagens, dedicatorias)

  // ---------- Estado normal ----------
  return (
    <Moldura>
      {/* Abertura: título, os três heróis animados e o contador de amor */}
      <section className="mx-auto flex min-h-[90vh] max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
        <Revelar>
          <h1 className="titulo-brilho fonte-comic text-5xl uppercase leading-none text-white sm:text-7xl">
            Uma história de super amor
          </h1>
        </Revelar>

        <Revelar atraso={300} className="mt-10 flex flex-wrap items-end justify-center gap-6">
          <div className="flutuar">
            <HeroiAnimado variante={0} className="h-36 w-28" />
          </div>
          <div className="flutuar" style={{ animationDelay: '-1s' }}>
            <HeroiAnimado variante={1} className="h-44 w-36" />
          </div>
          <div className="flutuar" style={{ animationDelay: '-2s' }}>
            <HeroiAnimado variante={2} className="h-36 w-28" />
          </div>
        </Revelar>

        <div className="mt-12">
          <ContadorAmor />
        </div>

        <p className="fonte-comic mt-10 animate-bounce text-2xl text-zinc-300">Deslize para baixo ↓</p>
      </section>

      {/* Painéis de fotos e, no fim de cada sessão, as dedicatórias */}
      <div className="mx-auto w-full">
        {itens.map((item, i) => {
          if (item.tipo === 'dedicatorias') {
            return (
              <div key={item.chave} className="max-w-full break-words">
                <CartaoDedicatorias textos={item.textos} />
              </div>
            )
          }

          const { momento } = item
          const data = momento.primeiraDaSessao ? formatarData(momento.img.created_at) : null

          return (
            <div key={`foto-${momento.img.id}`} className="max-w-full break-words">
              {momento.primeiraDaSessao && i > 0 && <Separador />}
              {data && <DataSessao data={data} />}
              <CartaoFoto momento={momento} />
              {/* Faixa com uma frase; a frase muda de foto para foto */}
              <FraseAmor indice={itens.slice(0, i).filter((x) => x.tipo === 'foto').length} />
            </div>
          )
        })}
      </div>

      {/* Fecho */}
      <section className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
        <Revelar>
          <Explosao className="mx-auto h-64 w-72 sm:h-72 sm:w-96" cor="#6d28d9">
            <p className="fonte-comic px-8 text-3xl leading-tight text-white [text-shadow:3px_3px_0_#000] sm:text-4xl">
              Obrigado por chegar até aqui amor ♥
            </p>
          </Explosao>
        </Revelar>

        {/* Nota sobre as frases: são originais, escritas à maneira dos personagens */}
        <p className="mt-10 max-w-md text-sm text-zinc-500">
          As frases com nomes de personagens são originais, escritas à maneira de cada um.
          Não são citações dos filmes.
        </p>
      </section>
      <AvaliacaoEstrelas/>
    </Moldura>
  )
}