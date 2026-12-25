import { useState } from 'react'

type Props = {
  onAbrir: () => void // chamado quando o fade-out termina
}

const DURACAO_FADE = 700 // ms (igual à classe duration-700)

// Tela de boas-vindas: é a única coisa visível até a pessoa abrir o presente
export default function TelaBoasVindas({ onAbrir }: Props) {
  // true a partir do momento em que a pessoa carrega no botão
  const [saindo, setSaindo] = useState(false)

  const abrir = () => {
    setSaindo(true)
    setTimeout(onAbrir, DURACAO_FADE) // espera o fade antes de mostrar o site
  }

  return (
    // O fundo fica fixo (é igual ao do site); só o conteúdo desaparece
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-rose-100 via-pink-50 to-violet-100 px-6 text-center">
      <div
        className={`flex flex-col items-center transition-all duration-700 ease-in ${
          saindo ? 'scale-110 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        {/* Caixa de presente, com a mesma sombra violeta das fotos */}
        <div aria-hidden="true" className="relative mb-12 h-32 w-32 -rotate-3">
          <div className="absolute inset-x-0 bottom-0 top-6 rounded-md bg-rose-400 shadow-[8px_8px_0_0_#7c3aed]" />
          <div className="absolute -inset-x-2 top-4 h-8 rounded-md bg-rose-500" />
          <div className="absolute bottom-0 left-1/2 top-4 w-5 -translate-x-1/2 bg-yellow-300" />
          <div className="absolute left-1/2 top-0 h-6 w-9 -translate-x-full -rotate-12 rounded-full border-4 border-yellow-300" />
          <div className="absolute left-1/2 top-0 h-6 w-9 rotate-12 rounded-full border-4 border-yellow-300" />
        </div>

        <h1 className="max-w-xl bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text pb-2 text-4xl font-extrabold leading-tight text-transparent sm:text-6xl">
          Tenho um presente para ti
        </h1>

        <button
          type="button"
          onClick={abrir}
          disabled={saindo} // evita cliques repetidos durante o fade
          className="mt-10 rounded-full bg-gradient-to-r from-rose-500 to-violet-500 px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:scale-105 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-violet-500 active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
        >
          Abrir o presente
        </button>
      </div>
    </main>
  )
}