import "./App.css"
import { useEffect, useRef, useState } from 'react'
import type { ReactNode, DragEvent } from 'react'
import { QRCode, useQRDownload } from 'react-qr-master'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import { supabase } from '../../supabaseClient'

// ---------------------------------------------------------------
// CONFIGURAÇÃO
// ---------------------------------------------------------------

// Caminho da página onde as informações são mostradas (a que usa GaleriaSessoes).
// ALTERE para a rota que usa no seu router.
const ROTA_GALERIA = '/momentos'

const MIN_FOTOS = 4 // mínimo de fotos por sessão
const MAX_FOTOS = 10 // máximo de fotos por sessão
const NUM_MENSAGENS = 3 // número de mensagens dedicadas (todas obrigatórias)
const MAX_DEDICATORIA = 300 // limite de caracteres de cada mensagem
const MAX_DESCRICAO = 200 // limite de caracteres da descrição de cada foto

// Gera um UUID v4.
// crypto.randomUUID() só existe em contextos seguros (https ou localhost); ao abrir a
// página por um IP da rede (http://192.168...) deixa de existir e rebenta.
// crypto.getRandomValues() funciona em qualquer contexto, por isso é o plano B.
const gerarId = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // versão 4
  b[8] = (b[8] & 0x3f) | 0x80 // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Ícone de coração (o mesmo em todas as páginas, para manter a identidade visual)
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

// Moldura comum (fundo em gradiente + cabeçalho).
// Fica FORA do componente principal para o React não a recriar a cada render
// (se estivesse dentro, as pré-visualizações e o QR Code piscariam a cada tecla).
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

// Gera um nome de ficheiro seguro para o Storage.
// O parâmetro "indice" evita que duas fotos da mesma sessão
// fiquem com o mesmo nome se forem enviadas no mesmo milissegundo.
const gerarNomeSeguro = (file: File, indice: number): string => {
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

  // Prefixo com a data + índice garante que o nome é único
  return `${Date.now()}-${indice}-${nomeLimpo}${extensao.toLowerCase()}`
}

// Classes partilhadas pelos campos de texto (evita repetir o mesmo estilo)
const classeCampo =
  'w-full rounded-full border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100'

// Classes partilhadas pelas caixas de texto grandes (mensagens)
const classeTextarea =
  'w-full resize-none rounded-3xl border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100'

// Cada foto tem um id próprio (para poder remover uma do meio sem baralhar as outras),
// o seu ficheiro, o seu título e a sua descrição
type Slot = { id: string; ficheiro: File | null; titulo: string; descricao: string }
const criarSlot = (): Slot => ({ id: gerarId(), ficheiro: null, titulo: '', descricao: '' })

// Hook que cria o URL temporário de pré-visualização de um ficheiro
// e o liberta quando o ficheiro muda ou o componente desaparece.
function usePreview(ficheiro: File | null): string | null {
  const [preview, setPreview] = useState<string | null>(null)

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

  return preview
}

// Uma foto: zona de escolher/largar + campo de título próprio.
// Fica FORA do componente principal pelo mesmo motivo da Moldura.
function SlotFoto({
  numero,
  slot,
  podeRemover,
  onChange,
  onRemover,
  onErro,
}: {
  numero: number
  slot: Slot
  podeRemover: boolean
  onChange: (novo: Slot) => void
  onRemover: () => void
  onErro: (texto: string) => void
}) {
  // Pré-visualização desta foto
  const preview = usePreview(slot.ficheiro)
  // Indica se o utilizador está a arrastar um ficheiro por cima desta zona
  const [aArrastar, setAArrastar] = useState(false)

  // Aceita apenas imagens
  const escolherFicheiro = (f: File | null | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      onErro('Escolha um ficheiro de imagem.')
      return
    }
    onChange({ ...slot, ficheiro: f })
  }

  // Quando o utilizador larga o ficheiro na zona tracejada
  const aoLargar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault() // impede o browser de abrir a imagem
    setAArrastar(false)
    escolherFicheiro(e.dataTransfer.files?.[0])
  }

  return (
    <div className="relative">
      {/* Zona para escolher/largar a foto; clicar em qualquer sítio abre o seletor */}
      <label
        onDragOver={(e) => {
          e.preventDefault() // necessário para permitir o "drop"
          setAArrastar(true)
        }}
        onDragLeave={() => setAArrastar(false)}
        onDrop={aoLargar}
        className={`group relative flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed transition ${
          aArrastar
            ? 'border-rose-400 bg-rose-50'
            : 'border-rose-200 bg-rose-50/50 hover:border-rose-400'
        }`}
      >
        {preview ? (
          <>
            {/* Pré-visualização a ocupar a zona inteira */}
            <img
              src={preview}
              alt={`Pré-visualização ${numero}`}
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
            <span className="px-2 text-center text-sm font-semibold text-rose-500">
              Foto {numero}: clique ou arraste
            </span>
          </div>
        )}

        {/* Input real escondido; o label acima faz de botão */}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => escolherFicheiro(e.target.files?.[0])}
        />
      </label>

      {/* Botão de remover: só existe quando há mais fotos do que o mínimo */}
      {podeRemover && (
        <button
          type="button"
          onClick={onRemover}
          aria-label={`Remover foto ${numero}`}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-lg font-bold text-rose-500 shadow transition hover:scale-110"
        >
          ×
        </button>
      )}

      {/* Campo de título próprio desta foto */}
      <input
        type="text"
        placeholder={`Título da foto ${numero}`}
        value={slot.titulo}
        onChange={(e) => onChange({ ...slot, titulo: e.target.value })}
        className={`${classeCampo} mt-4`}
      />

      {/* Descrição própria desta foto */}
      <textarea
        placeholder={`Descrição da foto ${numero}`}
        value={slot.descricao}
        maxLength={MAX_DESCRICAO}
        rows={3}
        onChange={(e) => onChange({ ...slot, descricao: e.target.value })}
        className={`${classeTextarea} mt-3`}
      />
      {/* Contador de caracteres */}
      <p className="mt-1 text-right text-xs text-slate-400">
        {slot.descricao.length}/{MAX_DESCRICAO}
      </p>
    </div>
  )
}

export default function PaginaUnica() {
  // ---------------------------------------------------------------
  // ESTADO DA PARTE DO UPLOAD
  // ---------------------------------------------------------------

  // As fotos da sessão (começa com o mínimo; o utilizador pode acrescentar mais)
  const [fotos, setFotos] = useState<Slot[]>(() =>
    Array.from({ length: MIN_FOTOS }, criarSlot)
  )
  // As mensagens dedicadas (sempre 3, todas obrigatórias)
  const [mensagens, setMensagens] = useState<string[]>(() =>
    Array.from({ length: NUM_MENSAGENS }, () => '')
  )
  // Controla o estado "a guardar"
  const [loading, setLoading] = useState(false)
  // Mensagem de feedback (substitui os alert); o tipo define a cor
  const [feedback, setFeedback] = useState<{
    tipo: 'ok' | 'erro'
    texto: string
  } | null>(null)
  // Link da página onde a sessão publicada é mostrada (null até publicar)
  const [linkPublicado, setLinkPublicado] = useState<string | null>(null)
  // true durante 2 segundos depois de copiar o link
  const [copiado, setCopiado] = useState(false)

  // ---------------------------------------------------------------
  // ESTADO DA PARTE DO QR CODE
  // ---------------------------------------------------------------

  // Endereço que o QR Code vai abrir (passa a ser o link publicado)
  const [link, setLink] = useState<string>('https://example.com')
  // Título que aparece no topo do PDF personalizado
  const [tituloPdf, setTituloPdf] = useState<string>('Meu QR Code')
  // Subtítulo que aparece por baixo do título no PDF personalizado
  const [subTitulo, setSubTitulo] = useState<string>('Escaneie o código QR abaixo')

  // ref para o QRCode no ecrã (usado pelo react-qr-master no download simples)
  const { ref, download } = useQRDownload()

  // ref para o container invisível que será capturado no PDF
  const pdfContainerRef = useRef<HTMLDivElement>(null)

  // ---------------------------------------------------------------
  // EFEITOS
  // ---------------------------------------------------------------

  // Define o título do separador do browser (só corre uma vez, ao abrir a página)
  useEffect(() => {
    document.title = 'Crie uma ponte para o vosso momento'
  }, [])

  // ---------------------------------------------------------------
  // FUNÇÕES DAS FOTOS E MENSAGENS
  // ---------------------------------------------------------------

  // Atualiza apenas a foto com o id indicado
  const atualizarFoto = (id: string, novo: Slot) => {
    setFeedback(null)
    setFotos((anterior) => anterior.map((f) => (f.id === id ? novo : f)))
  }

  // Acrescenta uma foto vazia (até ao máximo)
  const adicionarFoto = () => {
    setFotos((anterior) =>
      anterior.length < MAX_FOTOS ? [...anterior, criarSlot()] : anterior
    )
  }

  // Remove uma foto (nunca deixa ficar abaixo do mínimo)
  const removerFoto = (id: string) => {
    setFotos((anterior) =>
      anterior.length > MIN_FOTOS ? anterior.filter((f) => f.id !== id) : anterior
    )
  }

  // Atualiza o texto da mensagem na posição indicada
  const atualizarMensagem = (indice: number, texto: string) => {
    setFeedback(null)
    setMensagens((anterior) => anterior.map((m, i) => (i === indice ? texto : m)))
  }

  // ---------------------------------------------------------------
  // PUBLICAR
  // ---------------------------------------------------------------

  // A sessão só pode ser publicada quando:
  // - há pelo menos 4 fotos, todas com ficheiro e título
  // - as 3 mensagens estão preenchidas
  const podeGuardar =
    fotos.length >= MIN_FOTOS &&
    fotos.every((f) => f.ficheiro && f.titulo.trim() && f.descricao.trim()) &&
    mensagens.every((m) => m.trim()) &&
    !loading

  const handleUpload = async () => {
    if (!podeGuardar) return
    setLoading(true)
    setFeedback(null)

    try {
      // Identificador comum a todas as fotos desta sessão
      const sessao = gerarId()

      // 1. Para cada foto: upload para o Storage + obter o URL público.
      // Promise.all envia todas ao mesmo tempo e mantém a ordem.
      const urls = await Promise.all(
        fotos.map(async (foto, i) => {
          const f = foto.ficheiro as File
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('images')
            .upload(gerarNomeSeguro(f, i), f, {
              cacheControl: '3600',
              upsert: false,
            })

          if (uploadError) throw uploadError

          const { data: urlData } = supabase.storage
            .from('images')
            .getPublicUrl(uploadData.path)

          return urlData.publicUrl
        })
      )

      // 2. Guardar as fotos na tabela "galeria", todas ligadas pela mesma sessão
      const { error: dbError } = await supabase.from('galeria').insert(
        fotos.map((foto, i) => ({
          titulo: foto.titulo.trim(),
          descricao: foto.descricao.trim(),
          url_image: urls[i],
          sessao,
        }))
      )

      if (dbError) throw dbError

      // 3. Guardar as mensagens na tabela "dedicatorias" (independentes das fotos),
      // ligadas à mesma sessão e com a ordem em que foram escritas
      const { error: msgError } = await supabase.from('dedicatorias').insert(
        mensagens.map((texto, i) => ({
          sessao,
          ordem: i + 1,
          texto: texto.trim(),
        }))
      )

      if (msgError) throw msgError

      // 4. Criar o link da página onde a sessão é mostrada
      const url = `${window.location.origin}${ROTA_GALERIA}?sessao=${sessao}`
      setLinkPublicado(url)
      setLink(url) // o QR Code passa a apontar para esta página

      // Sucesso: mostra mensagem e limpa o formulário para a sessão seguinte
      setFeedback({ tipo: 'ok', texto: 'Sessão publicada com sucesso!' })
      setFotos(Array.from({ length: MIN_FOTOS }, criarSlot))
      setMensagens(Array.from({ length: NUM_MENSAGENS }, () => ''))
    } catch (error) {
      console.error('Erro:', error)
      setFeedback({ tipo: 'erro', texto: 'Erro ao publicar a sessão.' })
    } finally {
      setLoading(false)
    }
  }

  // Copia o link publicado para a área de transferência
  const copiarLink = async () => {
    if (!linkPublicado) return
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(linkPublicado)
      } else {
        // Plano B para http (navigator.clipboard também só existe em contextos seguros)
        const campo = document.createElement('textarea')
        campo.value = linkPublicado
        document.body.appendChild(campo)
        campo.select()
        document.execCommand('copy')
        document.body.removeChild(campo)
      }
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch (error) {
      console.error('Não foi possível copiar:', error)
    }
  }

  // ---------------------------------------------------------------
  // FUNÇÃO DO PDF PERSONALIZADO
  // ---------------------------------------------------------------

  const baixarPDFPersonalizado = async () => {
    // Sem container não há nada para capturar
    if (!pdfContainerRef.current) return

    try {
      // 1. Captura o container HTML como imagem de alta resolução
      const canvas = await html2canvas(pdfContainerRef.current, {
        scale: 2, // dobra a resolução para impressão nítida
        backgroundColor: '#ffffff',
        useCORS: true,
      })

      const imgData = canvas.toDataURL('image/png')

      // 2. Cria o PDF com o mesmo tamanho do canvas capturado
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width, canvas.height],
      })

      // 3. Insere a imagem capturada na página
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height)

      // 4. Guarda o ficheiro
      pdf.save('qrcode-personalizado.pdf')
    } catch (error) {
      console.error('Erro ao gerar PDF:', error)
    }
  }

  // ---------------------------------------------------------------
  // INTERFACE
  // ---------------------------------------------------------------

  return (
    <Moldura>
      {/* Duas colunas em ecrãs grandes; uma por cima da outra no telemóvel */}
      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
        {/* ====================== CARTÃO 1: FOTOS + MENSAGENS ====================== */}
        <div className="mx-auto w-full overflow-hidden rounded-3xl bg-white shadow-xl">
          <div className="p-6 sm:p-8">
            <h1 className="text-2xl font-bold text-slate-800">
              Deposite o seu momento especial
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Adicione pelo menos {MIN_FOTOS} fotos e dê um título e uma descrição a cada uma.
            </p>

            {/* As fotos, cada uma com o seu título */}
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {fotos.map((foto, i) => (
                <SlotFoto
                  key={foto.id}
                  numero={i + 1}
                  slot={foto}
                  podeRemover={fotos.length > MIN_FOTOS}
                  onChange={(novo) => atualizarFoto(foto.id, novo)}
                  onRemover={() => removerFoto(foto.id)}
                  onErro={(texto) => setFeedback({ tipo: 'erro', texto })}
                />
              ))}
            </div>

            {/* Botão para acrescentar mais fotos (some quando chega ao máximo) */}
            {fotos.length < MAX_FOTOS && (
              <button
                type="button"
                onClick={adicionarFoto}
                className="mt-5 w-full rounded-full border border-dashed border-rose-300 px-6 py-3 text-sm font-semibold text-rose-500 transition hover:border-rose-400 hover:bg-rose-50"
              >
                + Adicionar outra foto ({fotos.length}/{MAX_FOTOS})
              </button>
            )}

            {/* As 3 mensagens dedicadas */}
            <h2 className="mt-8 text-xl font-bold text-slate-800">
              Dedicatórias
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Escreva as {NUM_MENSAGENS} mensagens que aparecem no fim, depois de todas as fotos.
            </p>

            <div className="mt-4 space-y-4">
              {mensagens.map((texto, i) => (
                <div key={i}>
                  <textarea
                    placeholder={`Mensagem dedicada ${i + 1}`}
                    value={texto}
                    maxLength={MAX_DEDICATORIA}
                    rows={4}
                    onChange={(e) => atualizarMensagem(i, e.target.value)}
                    className={classeTextarea}
                  />
                  {/* Contador de caracteres */}
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {texto.length}/{MAX_DEDICATORIA}
                  </p>
                </div>
              ))}
            </div>

            {/* Mensagem de sucesso/erro (só aparece quando existe) */}
            {feedback && (
              <p
                className={`mt-4 rounded-2xl px-4 py-3 text-center text-sm font-semibold ${
                  feedback.tipo === 'ok'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {feedback.tipo === 'ok' ? '✨ ' : '💔 '}
                {feedback.texto}
              </p>
            )}

            {/* Botão principal com o gradiente rosa */}
            <button
              onClick={handleUpload}
              disabled={!podeGuardar}
              className="mt-5 w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              {loading ? 'A publicar...' : 'Publicar sessão'}
            </button>

            {/* Link da página criada (só aparece depois de publicar) */}
            {linkPublicado && (
              <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                <p className="text-sm font-semibold text-slate-600">
                  Link da página criada
                </p>
                <p className="mt-1 break-all text-sm text-rose-600">{linkPublicado}</p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={copiarLink}
                    className="w-full rounded-full bg-white px-4 py-2 text-sm font-semibold text-rose-500 shadow-sm transition hover:scale-105"
                  >
                    {copiado ? 'Copiado ✓' : 'Copiar link'}
                  </button>
                  <a
                    href={linkPublicado}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-500 shadow-sm transition hover:scale-105"
                  >
                    Abrir página
                  </a>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  O QR Code ao lado já aponta para este link.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ======================== CARTÃO 2: QR CODE ======================== */}
        <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
          <div className="p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-slate-800">Criar QR Code</h2>
            <p className="mt-1 text-sm text-slate-500">
              Escreva o link e personalize o PDF.
            </p>

            {/* Campo do link */}
            <label className="mt-6 block text-sm font-semibold text-slate-600">
              Link
            </label>
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://example.com"
              className={`${classeCampo} mt-1.5`}
            />

            {/* Campo do título do PDF */}
            <label className="mt-4 block text-sm font-semibold text-slate-600">
              Título
            </label>
            <input
              type="text"
              value={tituloPdf}
              onChange={(e) => setTituloPdf(e.target.value)}
              placeholder="Título do PDF"
              className={`${classeCampo} mt-1.5`}
            />

            {/* Campo do subtítulo do PDF */}
            <label className="mt-4 block text-sm font-semibold text-slate-600">
              Subtítulo
            </label>
            <input
              type="text"
              value={subTitulo}
              onChange={(e) => setSubTitulo(e.target.value)}
              placeholder="Subtítulo do PDF"
              className={`${classeCampo} mt-1.5`}
            />

            {/* QR Code visível no ecrã, dentro de uma moldura suave */}
            <div className="mt-6 flex justify-center rounded-3xl border-2 border-dashed border-rose-200 bg-rose-50/50 p-5">
              {/* Fundo branco à volta do QR para manter o contraste */}
              <div className="rounded-2xl bg-white p-3 shadow-md">
                <QRCode ref={ref} value={link} size={256} />
              </div>
            </div>

            {/* Botões de download */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {/* Download simples, feito pelo react-qr-master */}
              <button
                onClick={() =>
                  download('pdf', { filename: 'qrcode.pdf', pixelSize: 512 })
                }
                className="w-full rounded-full border border-rose-200 bg-white px-6 py-3 font-semibold text-rose-500 shadow-sm transition hover:scale-105 hover:border-rose-400 active:scale-95"
              >
                PDF simples
              </button>

              {/* Download do PDF personalizado */}
              <button
                onClick={baixarPDFPersonalizado}
                className="w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95"
              >
                PDF personalizado
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Container INVISÍVEL — é isto que será capturado no PDF       */}
      {/* Posicionado fora do ecrã para não interferir no layout       */}
      {/* Usa estilos inline (cores em hex) para o html2canvas         */}
      {/* os reproduzir sem problemas                                  */}
      {/* ============================================================ */}
      <div
        ref={pdfContainerRef}
        style={{
          position: 'absolute',
          left: '-9999px',
          top: 0,
          width: '400px',
          padding: '40px',
          backgroundColor: '#ffffff',
          textAlign: 'center',
          fontFamily: 'Arial, sans-serif',
          color: '#000000',
        }}
      >
        <h1 style={{ fontSize: '24px', margin: '0 0 8px 0' }}>{tituloPdf}</h1>
        <p style={{ fontSize: '14px', margin: '0 0 24px 0', color: '#555' }}>
          {subTitulo}
        </p>

        {/* QR Code dentro do PDF — tamanho controlado pela prop size */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <QRCode value={link} size={120} />
        </div>

        <p style={{ fontSize: '12px', marginTop: '24px', color: '#888' }}>
          Gerado em {new Date().toLocaleDateString('pt-PT')}
        </p>
      </div>
    </Moldura>
  )
}