import "./App.css"
import { useEffect, useRef, useState } from 'react'
import type { ReactNode, DragEvent, FormEvent, ComponentProps} from 'react'
import type { User } from '@supabase/supabase-js'
import { QRCode, useQRDownload } from 'react-qr-master'

import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import { supabase } from '../../supabaseClient'
import FeedbackRecebido from '../components/FeedbackRecebido'

// ---------------- CONFIGURAÇÃO ----------------

// As rotas têm de ser iguais às do src/router.tsx
const TEMPLATES = [
  { id: 'galeria', nome: 'Galeria', rota: '/Galeria' },
  { id: 'MarvelPage', nome: 'Marvel Page', rota: '/Marvel_Page' },
] as const
type TemplateId = (typeof TEMPLATES)[number]['id']

const MIN_FOTOS = 4
const MAX_FOTOS = 10
const NUM_MENSAGENS = 3
const MAX_DEDICATORIA = 300
const MAX_DESCRICAO = 200
const MIN_PALAVRA_PASSE = 6

// UUID v4, com plano B para páginas abertas por http num IP da rede
const gerarId = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const traduzirErroAuth = (mensagem: string): string => {
  const m = mensagem.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Email ou palavra-passe incorretos.'
  if (m.includes('email not confirmed')) return 'Confirme primeiro o seu email (verifique a caixa de entrada).'
  if (m.includes('already registered')) return 'Já existe uma conta com este email.'
  if (m.includes('password should be at least'))
    return `A palavra-passe deve ter pelo menos ${MIN_PALAVRA_PASSE} caracteres.`
  if (m.includes('valid email') || m.includes('invalid email')) return 'Introduza um email válido.'
  if (m.includes('rate limit')) return 'Demasiadas tentativas. Aguarde um pouco e tente de novo.'
  return 'Não foi possível autenticar. Tente de novo.'
}

function IconeCoracao() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}

function IconeImagem() {
  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="9" cy="9" r="1.8" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  )
}

// Moldura comum (fundo + cabeçalho)
function Moldura({ children, acoes }: { children: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-100 via-pink-50 to-violet-100">
      <header className="sticky top-0 z-10 border-b border-white/60 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-2 text-rose-500">
            <IconeCoracao />
            <span className="bg-gradient-to-r from-rose-500 to-violet-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
              Conexão
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-full bg-rose-500/10 px-4 py-1.5 text-sm font-semibold text-rose-600">
              Momentos com a pessoa que amas
            </div>
            {acoes}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  )
}

// Nome de ficheiro seguro e único para o Storage
const gerarNomeSeguro = (file: File, indice: number): string => {
  const ultimoPonto = file.name.lastIndexOf('.')
  const extensao = ultimoPonto !== -1 ? file.name.slice(ultimoPonto) : ''
  const nomeBase = ultimoPonto !== -1 ? file.name.slice(0, ultimoPonto) : file.name
  const nomeLimpo = nomeBase
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `${Date.now()}-${indice}-${nomeLimpo}${extensao.toLowerCase()}`
}

const classeCampo =
  'w-full rounded-full border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100'

const classeTextarea =
  'w-full resize-none rounded-3xl border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100'

type Slot = { id: string; ficheiro: File | null; titulo: string; descricao: string }
const criarSlot = (): Slot => ({ id: gerarId(), ficheiro: null, titulo: '', descricao: '' })

// URL temporário de pré-visualização
function usePreview(ficheiro: File | null): string | null {
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!ficheiro) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(ficheiro)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [ficheiro])

  return preview
}

// ---------------- ENTRAR / CRIAR CONTA ----------------

function Autenticacao() {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [palavraPasse, setPalavraPasse] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    setAEnviar(true)
    setAviso(null)

    try {
      if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: palavraPasse,
        })
        if (error) throw error

        // Sem sessão = o projeto exige confirmação por email
        if (!data.session) {
          setAviso({ tipo: 'ok', texto: 'Conta criada! Confirme o seu email para poder entrar.' })
          setModo('entrar')
          setPalavraPasse('')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: palavraPasse,
        })
        if (error) throw error
      }
    } catch (error) {
      console.error('Erro de autenticação:', error)
      const texto =
        error instanceof Error
          ? traduzirErroAuth(error.message)
          : 'Não foi possível autenticar. Tente de novo.'
      setAviso({ tipo: 'erro', texto })
    } finally {
      setAEnviar(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
      <form onSubmit={submeter} className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-800">
          {modo === 'entrar' ? 'Entrar na sua conta' : 'Criar conta'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {modo === 'entrar'
            ? 'Inicie sessão para publicar e gerir os seus momentos.'
            : 'Cada conta tem a sua própria coleção e o seu próprio link.'}
        </p>

        <label className="mt-6 block text-sm font-semibold text-slate-600">Email</label>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="o.seu@email.com"
          className={`${classeCampo} mt-1.5`}
        />

        <label className="mt-4 block text-sm font-semibold text-slate-600">Palavra-passe</label>
        <input
          type="password"
          required
          minLength={MIN_PALAVRA_PASSE}
          autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
          value={palavraPasse}
          onChange={(e) => setPalavraPasse(e.target.value)}
          placeholder={`Pelo menos ${MIN_PALAVRA_PASSE} caracteres`}
          className={`${classeCampo} mt-1.5`}
        />

        {aviso && (
          <p
            className={`mt-4 rounded-2xl px-4 py-3 text-center text-sm font-semibold ${
              aviso.tipo === 'ok' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {aviso.texto}
          </p>
        )}

        <button
          type="submit"
          disabled={aEnviar}
          className="mt-5 w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          {aEnviar ? 'Aguarde...' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>

        <button
          type="button"
          onClick={() => {
            setModo(modo === 'entrar' ? 'criar' : 'entrar')
            setAviso(null)
          }}
          className="mt-4 w-full text-center text-sm font-semibold text-rose-500 hover:underline"
        >
          {modo === 'entrar' ? 'Ainda não tem conta? Criar conta' : 'Já tem conta? Entrar'}
        </button>
      </form>
    </div>
  )
}

// ---------------- UMA FOTO ----------------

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
  const preview = usePreview(slot.ficheiro)
  const [aArrastar, setAArrastar] = useState(false)

  const escolherFicheiro = (f: File | null | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      onErro('Escolha um ficheiro de imagem.')
      return
    }
    onChange({ ...slot, ficheiro: f })
  }

  const aoLargar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setAArrastar(false)
    escolherFicheiro(e.dataTransfer.files?.[0])
  }

  return (
    <div className="relative">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setAArrastar(true)
        }}
        onDragLeave={() => setAArrastar(false)}
        onDrop={aoLargar}
        className={`group relative flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed transition ${
          aArrastar ? 'border-rose-400 bg-rose-50' : 'border-rose-200 bg-rose-50/50 hover:border-rose-400'
        }`}
      >
        {preview ? (
          <>
            <img src={preview} alt={`Pré-visualização ${numero}`} className="absolute inset-0 h-full w-full object-cover" />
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
        <input type="file" accept="image/*" className="hidden" onChange={(e) => escolherFicheiro(e.target.files?.[0])} />
      </label>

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

      <input
        type="text"
        placeholder={`Título da foto ${numero}`}
        value={slot.titulo}
        onChange={(e) => onChange({ ...slot, titulo: e.target.value })}
        className={`${classeCampo} mt-4`}
      />
      <textarea
        placeholder={`Descrição da foto ${numero}`}
        value={slot.descricao}
        maxLength={MAX_DESCRICAO}
        rows={3}
        onChange={(e) => onChange({ ...slot, descricao: e.target.value })}
        className={`${classeTextarea} mt-3`}
      />
      <p className="mt-1 text-right text-xs text-slate-400">
        {slot.descricao.length}/{MAX_DESCRICAO}
      </p>
    </div>
  )
}

// ---------------- PÁGINA ----------------

export default function PaginaUnica() {
  const [utilizador, setUtilizador] = useState<User | null>(null)
  const [aCarregarSessao, setACarregarSessao] = useState(true)
  const [fotos, setFotos] = useState<Slot[]>(() => Array.from({ length: MIN_FOTOS }, criarSlot))
  const [mensagens, setMensagens] = useState<string[]>(() =>
    Array.from({ length: NUM_MENSAGENS }, () => '')
  )
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [copiado, setCopiado] = useState(false)

  // Template escolhido (fica guardado no browser)
  const [template, setTemplate] = useState<TemplateId>(() =>
    localStorage.getItem('template-site') === 'MarvelPage' ? 'MarvelPage' : 'galeria'
  )

  const [link, setLink] = useState<string>('https://example.com')
  const [tituloPdf, setTituloPdf] = useState<string>('Meu QR Code')
  const [subTitulo, setSubTitulo] = useState<string>('Escaneie o código QR abaixo')
  const { ref, download } = useQRDownload()
  const pdfContainerRef = useRef<HTMLDivElement>(null)
  const estiloQR: Omit<ComponentProps<typeof QRCode>, 'value'> = {
  shape: 'rounded',
  cornerStyle: 'rounded',
  eyeShape: 'circle',
  eyeColor: '#9f1239',
  gradient: { type: 'linear', colors: ['#be123c', '#6d28d9'], rotation: 45 },
  level: 'H',
  label: 'Tenho um presente para ti',
  labelStyle: 'pill',
}
  // Link da coleção: muda com a conta e com o template
  const rotaTemplate = TEMPLATES.find((t) => t.id === template)!.rota
  const linkConta = utilizador
    ? `${window.location.origin}${rotaTemplate}?conta=${utilizador.id}`
    : null

  useEffect(() => {
    localStorage.setItem('template-site', template)
  }, [template])

  useEffect(() => {
    document.title = 'Crie uma ponte para o vosso momento'
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUtilizador(data.session?.user ?? null)
      setACarregarSessao(false)
    })
    const { data: subscricao } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      setUtilizador(sessao?.user ?? null)
    })
    return () => subscricao.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (linkConta) setLink(linkConta)
  }, [linkConta])

  const atualizarFoto = (id: string, novo: Slot) => {
    setFeedback(null)
    setFotos((anterior) => anterior.map((f) => (f.id === id ? novo : f)))
  }

  const adicionarFoto = () => {
    setFotos((anterior) => (anterior.length < MAX_FOTOS ? [...anterior, criarSlot()] : anterior))
  }

  const removerFoto = (id: string) => {
    setFotos((anterior) =>
      anterior.length > MIN_FOTOS ? anterior.filter((f) => f.id !== id) : anterior
    )
  }

  const atualizarMensagem = (indice: number, texto: string) => {
    setFeedback(null)
    setMensagens((anterior) => anterior.map((m, i) => (i === indice ? texto : m)))
  }

  const terminarSessao = async () => {
    await supabase.auth.signOut()
    setFotos(Array.from({ length: MIN_FOTOS }, criarSlot))
    setMensagens(Array.from({ length: NUM_MENSAGENS }, () => ''))
    setFeedback(null)
    setLink('https://example.com')
  }

  const podeGuardar =
    !!utilizador &&
    fotos.length >= MIN_FOTOS &&
    fotos.every((f) => f.ficheiro && f.titulo.trim() && f.descricao.trim()) &&
    mensagens.every((m) => m.trim()) &&
    !loading

  const handleUpload = async () => {
    if (!podeGuardar || !utilizador) return
    setLoading(true)
    setFeedback(null)

    try {
      const sessao = gerarId()

      // 1. Upload das fotos para a pasta da conta
      const urls = await Promise.all(
        fotos.map(async (foto, i) => {
          const f = foto.ficheiro as File
          const caminho = `${utilizador.id}/${gerarNomeSeguro(f, i)}`
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('images')
            .upload(caminho, f, { cacheControl: '3600', upsert: false })
          if (uploadError) throw uploadError
          return supabase.storage.from('images').getPublicUrl(uploadData.path).data.publicUrl
        })
      )

      // 2. Fotos na tabela "galeria"
      const { error: dbError } = await supabase.from('galeria').insert(
        fotos.map((foto, i) => ({
          titulo: foto.titulo.trim(),
          descricao: foto.descricao.trim(),
          url_image: urls[i],
          sessao,
          user_id: utilizador.id,
        }))
      )
      if (dbError) throw dbError

      // 3. Mensagens na tabela "dedicatorias"
      const { error: msgError } = await supabase.from('dedicatorias').insert(
        mensagens.map((texto, i) => ({
          sessao,
          ordem: i + 1,
          texto: texto.trim(),
          user_id: utilizador.id,
        }))
      )
      if (msgError) throw msgError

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

  const copiarLink = async () => {
    if (!linkConta) return
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(linkConta)
      } else {
        const campo = document.createElement('textarea')
        campo.value = linkConta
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

  const baixarPDFPersonalizado = async () => {
    if (!pdfContainerRef.current) return
    try {
      const canvas = await html2canvas(pdfContainerRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
      })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width, canvas.height],
      })
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height)
      pdf.save('qrcode-personalizado.pdf')
    } catch (error) {
      console.error('Erro ao gerar PDF:', error)
    }
  }

  // Os returns antecipados ficam depois de todos os hooks
  if (aCarregarSessao) {
    return (
      <Moldura>
        <p className="py-20 text-center text-sm font-semibold text-slate-500">A carregar...</p>
      </Moldura>
    )
  }

  if (!utilizador) {
    return (
      <Moldura>
        <Autenticacao />
      </Moldura>
    )
  }

  return (
    <Moldura
      acoes={
        <div className="flex items-center gap-2">
          <span className="max-w-[12rem] truncate text-sm text-slate-600">{utilizador.email}</span>
          <button
            type="button"
            onClick={terminarSessao}
            className="rounded-full border border-rose-200 bg-white px-4 py-1.5 text-sm font-semibold text-rose-500 transition hover:border-rose-400"
          >
            Sair
          </button>
        </div>
      }
    >
      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
        {/* CARTÃO 1: FOTOS + MENSAGENS */}
        <div className="mx-auto w-full overflow-hidden rounded-3xl bg-white shadow-xl">
          <div className="p-6 sm:p-8">
            <h1 className="text-2xl font-bold text-slate-800">Deposite o seu momento especial</h1>
            <p className="mt-1 text-sm text-slate-500">
              Adicione pelo menos {MIN_FOTOS} fotos e dê um título e uma descrição a cada uma.
            </p>

            {/* Escolha do template */}
            <fieldset className="mt-5">
              <legend className="text-sm font-semibold text-slate-600">Template do site</legend>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {TEMPLATES.map((t) => (
                  <label
                    key={t.id}
                    className={`cursor-pointer rounded-2xl border-2 px-4 py-3 text-center text-sm font-semibold transition focus-within:ring-4 focus-within:ring-rose-100 ${
                      template === t.id
                        ? 'border-rose-500 bg-rose-50 text-rose-600'
                        : 'border-rose-100 bg-white text-slate-500 hover:border-rose-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="template"
                      value={t.id}
                      checked={template === t.id}
                      onChange={() => setTemplate(t.id)}
                      className="sr-only"
                    />
                    {t.nome}
                  </label>
                ))}
              </div>
            </fieldset>

            {linkConta && (
              <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                <p className="text-sm font-semibold text-slate-600">Link da sua coleção</p>
                <p className="mt-1 break-all text-sm text-rose-600">{linkConta}</p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={copiarLink}
                    className="w-full rounded-full bg-white px-4 py-2 text-sm font-semibold text-rose-500 shadow-sm transition hover:scale-105"
                  >
                    {copiado ? 'Copiado ✓' : 'Copiar link'}
                  </button>
                  <a
                    href={linkConta}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-500 shadow-sm transition hover:scale-105"
                  >
                    Abrir página
                  </a>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Só quem tiver este link vê as sessões publicadas por esta conta. O QR Code ao lado
                  já aponta para ele.
                </p>
              </div>
            )}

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

            {fotos.length < MAX_FOTOS && (
              <button
                type="button"
                onClick={adicionarFoto}
                className="mt-5 w-full rounded-full border border-dashed border-rose-300 px-6 py-3 text-sm font-semibold text-rose-500 transition hover:border-rose-400 hover:bg-rose-50"
              >
                + Adicionar outra foto ({fotos.length}/{MAX_FOTOS})
              </button>
            )}

            <h2 className="mt-8 text-xl font-bold text-slate-800">Dedicatórias</h2>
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
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {texto.length}/{MAX_DEDICATORIA}
                  </p>
                </div>
              ))}
            </div>

            {feedback && (
              <p
                className={`mt-4 rounded-2xl px-4 py-3 text-center text-sm font-semibold ${
                  feedback.tipo === 'ok' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                }`}
              >
                {feedback.tipo === 'ok' ? '✨ ' : '💔 '}
                {feedback.texto}
              </p>
            )}

            <button
              onClick={handleUpload}
              disabled={!podeGuardar}
              className="mt-5 w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              {loading ? 'A publicar...' : 'Publicar sessão'}
            </button>
          </div>
        </div>

        {/* CARTÃO 2: QR CODE */}
        <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
          <div className="p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-slate-800">Criar QR Code</h2>
            <p className="mt-1 text-sm text-slate-500">Escreva o link e personalize o PDF.</p>

            <label className="mt-6 block text-sm font-semibold text-slate-600">Link</label>
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://example.com"
              className={`${classeCampo} mt-1.5`}
            />
            <label className="mt-4 block text-sm font-semibold text-slate-600">Título</label>
            <input
              type="text"
              value={tituloPdf}
              onChange={(e) => setTituloPdf(e.target.value)}
              placeholder="Título do PDF"
              className={`${classeCampo} mt-1.5`}
            />
            <label className="mt-4 block text-sm font-semibold text-slate-600">Subtítulo</label>
            <input
              type="text"
              value={subTitulo}
              onChange={(e) => setSubTitulo(e.target.value)}
              placeholder="Subtítulo do PDF"
              className={`${classeCampo} mt-1.5`}
            />

            <div className="mt-6 flex justify-center rounded-3xl border-2 border-dashed border-rose-200 bg-rose-50/50 p-5">
              <div className="rounded-2xl bg-white p-3 shadow-md">
                <QRCode ref={ref} value={link} size={256} {...estiloQR} />
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => download('pdf', { filename: 'qrcode.pdf', pixelSize: 512 })}
                className="w-full rounded-full border border-rose-200 bg-white px-6 py-3 font-semibold text-rose-500 shadow-sm transition hover:scale-105 hover:border-rose-400 active:scale-95"
              >
                PDF simples
              </button>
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

      {/* Container fora do ecrã, capturado no PDF (estilos inline para o html2canvas) */}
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
        <p style={{ fontSize: '14px', margin: '0 0 24px 0', color: '#555' }}>{subTitulo}</p>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <QRCode value={link} size={200}{...estiloQR} />
        </div>
        <p style={{ fontSize: '12px', marginTop: '24px', color: '#888' }}>
          Gerado em {new Date().toLocaleDateString('pt-PT')}
        </p>
      </div>

      <FeedbackRecebido />
    </Moldura>
  )
}