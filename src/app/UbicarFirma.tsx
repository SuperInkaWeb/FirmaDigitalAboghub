"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PageViewport } from "pdfjs-dist";

// Debe coincidir con el backend (ANCHOS_SELLO y PROPORCION_SELLO en main.py)
export const ANCHOS_SELLO = { pequeno: 130, mediano: 180, grande: 250 } as const;
export type Tamano = keyof typeof ANCHOS_SELLO;
const PROPORCION_SELLO = 2.8;
const MARGEN = 36;

// Ubicación que se manda al servidor: página (desde 1) y esquina inferior
// izquierda del sello, en puntos del PDF
export type Ubicacion = { pagina: number; x: number; y: number };

type Props = {
  archivo: File;
  nombre: string;
  tamano: Tamano;
  onCambio: (ubicacion: Ubicacion) => void;
};

export default function UbicarFirma({ archivo, nombre, tamano, onCambio }: Props) {
  const [documento, setDocumento] = useState<PDFDocumentProxy | null>(null);
  const [pagina, setPagina] = useState(1);
  const [vista, setVista] = useState<{ viewport: PageViewport; escala: number } | null>(null);
  // Posición del sello en puntos, desde la esquina superior izquierda de la página
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [error, setError] = useState("");

  const refContenedor = useRef<HTMLDivElement>(null);
  const refCanvas = useRef<HTMLCanvasElement>(null);
  const arrastre = useRef<{ dx: number; dy: number } | null>(null);

  const anchoSello = ANCHOS_SELLO[tamano];
  const altoSello = anchoSello / PROPORCION_SELLO;

  // 1) Abrir el PDF (en el navegador; no se sube nada hasta pulsar Firmar)
  useEffect(() => {
    let cancelado = false;
    let tareaCarga: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const carga = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) });
        tareaCarga = carga;
        const doc = await carga.promise;
        if (cancelado) return;
        setDocumento(doc);
        setPagina(doc.numPages); // por defecto, la última página
        setPos(null);
        setError("");
      } catch {
        if (!cancelado) setError("No se pudo mostrar el PDF. Revisa que el archivo no esté dañado.");
      }
    })();
    return () => {
      cancelado = true;
      tareaCarga?.destroy();
    };
  }, [archivo]);

  // 2) Dibujar la página elegida
  useEffect(() => {
    if (!documento || !refCanvas.current || !refContenedor.current) return;
    let cancelado = false;
    let tarea: { cancel: () => void } | null = null;
    (async () => {
      const pag = await documento.getPage(pagina);
      if (cancelado) return;
      const base = pag.getViewport({ scale: 1 });
      const escala = refContenedor.current!.clientWidth / base.width;
      const viewport = pag.getViewport({ scale: escala });
      const canvas = refCanvas.current!;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const render = pag.render({
        canvas,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      tarea = render;
      await render.promise.catch(() => {});
      if (cancelado) return;
      setVista({ viewport: base, escala });
    })();
    return () => {
      cancelado = true;
      tarea?.cancel();
    };
  }, [documento, pagina]);

  // Posición inicial: abajo a la derecha
  const anchoPag = vista?.viewport.width ?? 0;
  const altoPag = vista?.viewport.height ?? 0;
  const actual =
    pos ?? { left: anchoPag - MARGEN - anchoSello, top: altoPag - MARGEN - altoSello };

  // 3) Avisar al formulario dónde quedó el sello (en coordenadas del PDF)
  useEffect(() => {
    if (!vista) return;
    const left = Math.min(Math.max(actual.left, 0), anchoPag - anchoSello);
    const top = Math.min(Math.max(actual.top, 0), altoPag - altoSello);
    const [x1, y1] = vista.viewport.convertToPdfPoint(left, top + altoSello);
    const [x2, y2] = vista.viewport.convertToPdfPoint(left + anchoSello, top);
    onCambio({ pagina, x: Math.min(x1, x2), y: Math.min(y1, y2) });
  }, [vista, pagina, actual.left, actual.top, anchoSello, altoSello, anchoPag, altoPag, onCambio]);

  function mover(clientX: number, clientY: number, dx: number, dy: number) {
    if (!vista || !refContenedor.current) return;
    const caja = refContenedor.current.getBoundingClientRect();
    const left = (clientX - caja.left) / vista.escala - dx;
    const top = (clientY - caja.top) / vista.escala - dy;
    setPos({
      left: Math.min(Math.max(left, 0), anchoPag - anchoSello),
      top: Math.min(Math.max(top, 0), altoPag - altoSello),
    });
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const escala = vista?.escala ?? 1;
  const altoPx = altoSello * escala;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">Arrastra la firma a donde quieras</span>
        {documento && documento.numPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              disabled={pagina <= 1}
              className="rounded border border-gray-300 px-2 py-0.5 disabled:opacity-40"
            >
              ◀
            </button>
            <span>
              Página {pagina} de {documento.numPages}
            </span>
            <button
              type="button"
              onClick={() => setPagina((p) => Math.min(documento.numPages, p + 1))}
              disabled={pagina >= documento.numPages}
              className="rounded border border-gray-300 px-2 py-0.5 disabled:opacity-40"
            >
              ▶
            </button>
          </div>
        )}
      </div>

      <div
        ref={refContenedor}
        className="relative w-full touch-none select-none overflow-hidden rounded-lg ring-1 ring-gray-300"
        onPointerDown={(e) => {
          // Clic en cualquier parte de la página: la firma salta ahí
          if (e.target === e.currentTarget || e.target === refCanvas.current) {
            mover(e.clientX, e.clientY, anchoSello / 2, altoSello / 2);
          }
        }}
      >
        <canvas ref={refCanvas} className="block" />
        {vista && (
          <div
            className="absolute flex cursor-move items-center gap-[4%] rounded-sm bg-white/80 outline-2 outline-dashed outline-blue-500"
            style={{
              left: actual.left * escala,
              top: actual.top * escala,
              width: anchoSello * escala,
              height: altoPx,
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const caja = refContenedor.current!.getBoundingClientRect();
              arrastre.current = {
                dx: (e.clientX - caja.left) / escala - actual.left,
                dy: (e.clientY - caja.top) / escala - actual.top,
              };
            }}
            onPointerMove={(e) => {
              if (arrastre.current) mover(e.clientX, e.clientY, arrastre.current.dx, arrastre.current.dy);
            }}
            onPointerUp={() => {
              arrastre.current = null;
            }}
          >
            <MiniQR lado={altoPx} />
            <div className="min-w-0 overflow-hidden font-mono leading-tight text-black">
              <div style={{ fontSize: altoPx * 0.11 }}>Firmado electrónicamente por:</div>
              <div className="font-bold" style={{ fontSize: altoPx * 0.17 }}>
                {nombre}
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500">
        Esta es una vista previa: el QR real y la fecha se ponen al firmar.
      </p>
    </div>
  );
}

// Dibujo de un QR de muestra (solo para la vista previa)
function MiniQR({ lado }: { lado: number }) {
  return (
    <svg width={lado} height={lado} viewBox="0 0 7 7" className="shrink-0" aria-hidden>
      <rect width="7" height="7" fill="white" />
      <path
        d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0z M1 1v1h1V1zM5 1v1h1V1zM1 5v1h1V5z M4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z"
        fill="black"
        fillRule="evenodd"
      />
    </svg>
  );
}
