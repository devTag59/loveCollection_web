import { useEffect, useRef, useState } from 'react'
import type { ReactNode, DragEvent } from 'react'
import { supabase } from '../../supabaseClient'

// Ícone de coração (o mesmo da Galeria, para manter a identidade visual)
function IconeCoracao() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-7 w-7"
      fill="currentColor" // sempre preenchido no cabeçalho
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}

// Ícone de "câmara/imagem" para a zona de largar ficheiros
function IconeImagem() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-10 w-10"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="9" cy="9" r="1.8" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  )
}

// Moldura comum (fundo em gradiente + cabeçalho), igual à da Galeria.
// Fica FORA do componente principal para o React não a recriar a cada render
// (se estivesse dentro, o pré-visualizador da imagem piscaria a cada tecla).
function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-100 via-pink-50 to-violet-100">
      {/* Cabeçalho fixo no topo, com efeito de vidro */}
      <header className="sticky top-0 z-10 border-b border-white/60 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2 text-rose-500">
            <IconeCoracao />
            <span className="bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
              Conexão
            </span>
          </div>
          {/* Etiqueta a indicar em que ecrã estamos */}
          <div className="rounded-full bg-rose-500/10 px-4 py-1.5 text-sm font-semibold text-rose-600">
            Momentos com a pessoa que amas
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  )
}

// Gera um nome de ficheiro seguro para o Storage
const gerarNomeSeguro = (file: File): string => {
  // Posição do último ponto (separa o nome da extensão)
  const ultimoPonto = file.name.lastIndexOf('.')
  // Extensão com o ponto (ex.: ".jpg"); vazia se não existir
  const extensao = ultimoPonto !== -1 ? file.name.slice(ultimoPonto) : ''
  // Nome sem a extensão
  const nomeBase = ultimoPonto !== -1 ? file.name.slice(0, ultimoPonto) : file.name

  const nomeLimpo = nomeBase
    .normalize('NFD') // separa letras dos acentos
    .replace(/[\u0300-\u036f]/g, '') // remove os acentos
    .replace(/[^a-zA-Z0-9-_]/g, '-') // troca símbolos por hífen
    .replace(/-+/g, '-') // junta hífenes repetidos
    .replace(/^-+|-+$/g, '') // remove hífenes no início e no fim
    .toLowerCase()

  // Prefixo com a data garante que o nome é único
  return `${Date.now()}-${nomeLimpo}${extensao.toLowerCase()}`
}

export default function UploadImagem() {
  // Texto do título
  const [titulo, setTitulo] = useState('')
  // Ficheiro escolhido (null quando não há nenhum)
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  // Controla o estado "a guardar"
  const [loading, setLoading] = useState(false)
  // Mensagem de feedback (substitui os alert); tipo define a cor
  const [mensagem, setMensagem] = useState<{
    tipo: 'ok' | 'erro'
    texto: string
  } | null>(null)
  // Indica se o utilizador está a arrastar um ficheiro por cima da zona
  const [aArrastar, setAArrastar] = useState(false)
  // URL temporário para mostrar a pré-visualização
  const [preview, setPreview] = useState<string | null>(null)
  // Referência ao input de ficheiro (para o limpar sem usar document.querySelector)
  const inputRef = useRef<HTMLInputElement>(null)

  // Cria/limpa a pré-visualização sempre que o ficheiro muda
  useEffect(() => {
    if (!ficheiro) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(ficheiro)
    setPreview(url)
    // Liberta a memória quando o ficheiro muda ou o componente desaparece
    return () => URL.revokeObjectURL(url)
  }, [ficheiro])

  // Aceita apenas imagens; devolve true se o ficheiro foi aceite
  const escolherFicheiro = (f: File | null | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      setMensagem({ tipo: 'erro', texto: 'Escolha um ficheiro de imagem.' })
      return
    }
    setMensagem(null)
    setFicheiro(f)
  }

  // Quando o utilizador larga o ficheiro na zona tracejada
  const aoLargar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault() // impede o browser de abrir a imagem
    setAArrastar(false)
    escolherFicheiro(e.dataTransfer.files?.[0])
  }

  const handleUpload = async () => {
    // Sem ficheiro ou sem título não faz nada
    if (!ficheiro || !titulo.trim()) return
    setLoading(true)
    setMensagem(null)

    try {
      // 1. Upload para o Storage com nome seguro
      const nomeFicheiro = gerarNomeSeguro(ficheiro)
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('images')
        .upload(nomeFicheiro, ficheiro, {
          cacheControl: '3600',
          upsert: false,
        })

      if (uploadError) throw uploadError

      // 2. Obter o URL público
      const { data: urlData } = supabase.storage
        .from('images')
        .getPublicUrl(uploadData.path)

      const urlPublico = urlData.publicUrl

      // 3. Guardar na tabela
      const { error: dbError } = await supabase
        .from('galeria')
        .insert([{ titulo: titulo.trim(), url_image: urlPublico }])

      if (dbError) throw dbError

      // Sucesso: mostra mensagem e limpa o formulário
      setMensagem({ tipo: 'ok', texto: 'Imagem guardada com sucesso!' })
      setTitulo('')
      setFicheiro(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (error) {
      console.error('Erro:', error)
      setMensagem({ tipo: 'erro', texto: 'Erro ao guardar a imagem.' })
    } finally {
      setLoading(false)
    }
  }

  // O botão só fica ativo quando há título e ficheiro e não está a guardar
  const podeGuardar = !!ficheiro && !!titulo.trim() && !loading

  return (
    <Moldura>
      {/* Cartão central do formulário */}
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
        <div className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-800">Deposite o seu momento especial</h1>
          <p className="mt-1 text-sm text-slate-500">
            Escolha uma foto e dê-lhe um nome.
          </p>

          {/* Zona para escolher/largar a foto; clicar em qualquer sítio abre o seletor */}
          <label
            onDragOver={(e) => {
              e.preventDefault() // necessário para permitir o "drop"
              setAArrastar(true)
            }}
            onDragLeave={() => setAArrastar(false)}
            onDrop={aoLargar}
            className={`group relative mt-6 flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed transition ${
              aArrastar
                ? 'border-rose-400 bg-rose-50'
                : 'border-rose-200 bg-rose-50/50 hover:border-rose-400'
            }`}
          >
            {preview ? (
              <>
                {/* Pré-visualização a ocupar a zona inteira, como nos cartões da Galeria */}
                <img
                  src={preview}
                  alt="Pré-visualização"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Degradê escuro em baixo para o texto ficar legível */}
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />
                <span className="absolute bottom-4 left-0 right-0 text-center text-sm font-semibold text-white drop-shadow">
                  Clique para trocar a foto
                </span>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 text-rose-400">
                <IconeImagem />
                <span className="text-sm font-semibold text-rose-500">
                  Clique ou arraste uma foto
                </span>
              </div>
            )}

            {/* Input real escondido; o label acima faz de botão */}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => escolherFicheiro(e.target.files?.[0])}
            />
          </label>

          {/* Campo do título */}
          <input
            type="text"
            placeholder="Título da imagem"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            className="mt-5 w-full rounded-full border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100"
          />

          {/* Mensagem de sucesso/erro (só aparece quando existe) */}
          {mensagem && (
            <p
              className={`mt-4 rounded-2xl px-4 py-3 text-center text-sm font-semibold ${
                mensagem.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              {mensagem.tipo === 'ok' ? '✨ ' : '💔 '}
              {mensagem.texto}
            </p>
          )}

          {/* Botão principal com o mesmo gradiente rosa da Galeria */}
          <button
            onClick={handleUpload}
            disabled={!podeGuardar}
            className="mt-5 w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
          >
            {loading ? 'A guardar...' : 'Guardar Imagem'}
          </button>
        </div>
      </div>
    </Moldura>
  )
}