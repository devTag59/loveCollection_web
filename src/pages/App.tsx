import "./App.css";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { QRCode, useQRDownload } from "react-qr-master";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

// Ícone de coração (o mesmo das outras páginas, para manter a identidade visual)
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
  );
}

// Moldura comum (fundo em gradiente + cabeçalho), igual à da Galeria e do Upload.
// Fica FORA do componente principal para o React não a recriar a cada render
// (se estivesse dentro, o QR Code seria recriado a cada tecla escrita).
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
            Gerar QR Code
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}

// Classes partilhadas pelos três campos de texto (evita repetir o mesmo estilo)
const classeCampo =
  "w-full rounded-full border border-rose-100 bg-rose-50/50 px-5 py-3 text-slate-800 placeholder-slate-400 outline-none transition focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100";

export default function Home() {
  // Endereço que o QR Code vai abrir
  const [link, setLink] = useState<string>("https://example.com");
  // Título que aparece no topo do PDF personalizado
  const [titulo, setTitulo] = useState<string>("Meu QR Code");
  // Subtítulo que aparece por baixo do título no PDF personalizado
  const [subTitulo, setSubTitulo] = useState<string>(
    "Escaneie o código QR abaixo"
  );

  // ref para o QRCode na tela (usado pelo react-qr-master no download simples)
  const { ref, download } = useQRDownload();

  // ref para o container invisível que será capturado no PDF
  const pdfContainerRef = useRef<HTMLDivElement>(null);

  const baixarPDFPersonalizado = async () => {
    // Sem container não há nada para capturar
    if (!pdfContainerRef.current) return;

    try {
      // 1. Captura o container HTML como imagem de alta resolução
      const canvas = await html2canvas(pdfContainerRef.current, {
        scale: 2, // dobra a resolução para impressão nítida
        backgroundColor: "#ffffff",
        useCORS: true,
      });

      const imgData = canvas.toDataURL("image/png");

      // 2. Cria o PDF com o mesmo tamanho do canvas capturado
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "px",
        format: [canvas.width, canvas.height],
      });

      // 3. Insere a imagem capturada na página
      pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);

      // 4. Salva o arquivo
      pdf.save("qrcode-personalizado.pdf");
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
    }
  };

  return (
    <Moldura>
      {/* Cartão central, igual ao do formulário de upload */}
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
        <div className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-800">
            Criar QR Code
          </h1>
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

          {/* Campo do título */}
          <label className="mt-4 block text-sm font-semibold text-slate-600">
            Título
          </label>
          <input
            type="text"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Título do PDF"
            className={`${classeCampo} mt-1.5`}
          />

          {/* Campo do subtítulo */}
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

          {/* QR Code visível na tela, dentro de uma moldura suave */}
          <div className="mt-6 flex justify-center rounded-3xl border-2 border-dashed border-rose-200 bg-rose-50/50 p-5">
            {/* Fundo branco à volta do QR para manter o contraste e ser lido facilmente */}
            <div className="rounded-2xl bg-white p-3 shadow-md">
              <QRCode ref={ref} value={link} size={256} />
            </div>
          </div>

          {/* Botões de download */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {/* Download simples, feito pelo react-qr-master */}
            <button
              onClick={() =>
                download("pdf", { filename: "qrcode.pdf", pixelSize: 512 })
              }
              className="w-full rounded-full border border-rose-200 bg-white px-6 py-3 font-semibold text-rose-500 shadow-sm transition hover:scale-105 hover:border-rose-400 active:scale-95"
            >
              PDF simples
            </button>

            {/* Download do PDF personalizado, com o gradiente rosa das outras páginas */}
            <button
              onClick={baixarPDFPersonalizado}
              className="w-full rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 font-semibold text-white shadow-lg transition hover:scale-105 active:scale-95"
            >
              PDF personalizado
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Container INVISÍVEL — é isso que será capturado no PDF       */}
      {/* Posicionado fora da tela para não interferir no layout       */}
      {/* Usa estilos inline (cores em hex) para o html2canvas         */}
      {/* os reproduzir sem problemas                                  */}
      {/* ============================================================ */}
      <div
        ref={pdfContainerRef}
        style={{
          position: "absolute",
          left: "-9999px",
          top: 0,
          width: "400px",
          padding: "40px",
          backgroundColor: "#ffffff",
          textAlign: "center",
          fontFamily: "Arial, sans-serif",
          color: "#000000",
        }}
      >
        <h1 style={{ fontSize: "24px", margin: "0 0 8px 0" }}>{titulo}</h1>
        <p style={{ fontSize: "14px", margin: "0 0 24px 0", color: "#555" }}>
          {subTitulo}
        </p>

        {/* QR Code dentro do PDF — tamanho controlado pela prop size */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <QRCode value={link} size={120} />
        </div>

        <p style={{ fontSize: "12px", marginTop: "24px", color: "#888" }}>
          Gerado em {new Date().toLocaleDateString("pt-BR")}
        </p>
      </div>
    </Moldura>
  );
}