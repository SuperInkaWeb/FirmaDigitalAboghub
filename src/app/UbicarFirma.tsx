"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PageViewport } from "pdfjs-dist";
import { BarraPaginas } from "./Paginas";

// Debe coincidir con el backend (ANCHOS_SELLO y PROPORCION_SELLO en main.py)
export const ANCHOS_SELLO = { pequeno: 110, mediano: 154, grande: 209 } as const;
export type Tamano = keyof typeof ANCHOS_SELLO;
const PROPORCION_SELLO = 110 / 36;
const MARGEN = 36;

// Ubicación que se manda al servidor: página (desde 1) y esquina inferior
// izquierda del sello, en puntos del PDF
export type Ubicacion = { pagina: number; x: number; y: number };

type Props = {
  archivo: File;
  // Imagen real del sello (la genera el servidor), para que la vista previa sea idéntica
  imagenSello: string | null;
  // Firma a mano (null mientras no se haya dibujado o subido)
  imagenFirma: string | null;
  // true: se usa una firma a mano
  aMano: boolean;
  // con firma a mano: si además va el sello debajo
  conSello: boolean;
  tamano: Tamano;
  onCambio: (ubicacion: Ubicacion) => void;
};

export default function UbicarFirma({ archivo, imagenSello, imagenFirma, aMano, conSello, tamano, onCambio }: Props) {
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
  // Firma a mano + sello: el recuadro mide el doble de alto (igual que en el servidor)
  const altoSello = (anchoSello / PROPORCION_SELLO) * (aMano && conSello ? 2 : 1);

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
  const elegida = pos ?? { left: anchoPag - MARGEN - anchoSello, top: altoPag - MARGEN - altoSello };
  // Siempre dentro de la página, aunque el recuadro crezca después de moverlo
  const actual = {
    left: Math.max(0, Math.min(elegida.left, anchoPag - anchoSello)),
    top: Math.max(0, Math.min(elegida.top, altoPag - altoSello)),
  };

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

  if (error) return <p className="text-sm text-red-300">{error}</p>;

  const escala = vista?.escala ?? 1;
  const altoPx = altoSello * escala;

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">Arrastra la firma a donde quieras</span>
      {documento && documento.numPages > 1 && (
        // La barra se queda arriba al bajar por la página
        <div className="sticky top-0 z-10 rounded-lg bg-slate-900/95 py-2">
          <BarraPaginas documento={documento} pagina={pagina} onIr={setPagina} />
          <p className="mt-1 text-center text-xs text-emerald-300">La firma irá en la página {pagina}</p>
        </div>
      )}

      <div
        ref={refContenedor}
        className="relative w-full touch-none select-none overflow-hidden rounded-lg ring-1 ring-white/15"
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
            className="absolute flex cursor-move flex-col items-center justify-end rounded-sm outline-2 outline-dashed outline-blue-500"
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
            {aMano && (
              <div className={`flex w-full ${conSello ? "h-1/2" : "h-full"}`}>
                {imagenFirma ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagenFirma} alt="Tu firma a mano" draggable={false} className="h-full w-full object-contain" />
                ) : (
                  <span className="m-auto text-center text-xs text-blue-500">Tu firma</span>
                )}
              </div>
            )}
            {(!aMano || conSello) &&
              (imagenSello ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imagenSello} alt="Sello" draggable={false} className={`w-full ${aMano ? "h-1/2" : "h-full"}`} />
              ) : (
                <span className="w-full text-center text-xs text-blue-300">Sello</span>
              ))}
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400">
        {aMano && !conSello ? "Vista previa: así quedará tu firma." : "Vista previa: al firmar, el QR lleva los datos reales y la hora exacta."}
      </p>
    </div>
  );
}
