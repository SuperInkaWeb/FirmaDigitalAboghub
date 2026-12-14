"use client";

import { useEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

// Para moverse rápido por un PDF largo: botones, ir a un número y miniaturas
type Props = {
  documento: PDFDocumentProxy;
  pagina: number;
  onIr: (pagina: number) => void;
};

const boton = "rounded-lg border border-white/15 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40";

export function BarraPaginas({ documento, pagina, onIr }: Props) {
  const total = documento.numPages;

  function irEscrita(caja: HTMLInputElement) {
    const numero = Math.round(Number(caja.value));
    const destino = numero ? Math.min(Math.max(numero, 1), total) : pagina;
    caja.value = String(destino);
    onIr(destino);
  }

  return (
    <div className="flex items-center justify-center gap-1.5 text-sm">
      <button type="button" className={boton} disabled={pagina <= 1} onClick={() => onIr(1)} title="Primera página" aria-label="Primera página">⏮</button>
      <button type="button" className={boton} disabled={pagina <= 1} onClick={() => onIr(pagina - 1)} title="Anterior" aria-label="Página anterior">◀</button>
      <span className="px-1">Página</span>
      <input
        key={pagina}
        type="number"
        min={1}
        max={total}
        defaultValue={pagina}
        aria-label="Ir a la página"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => irEscrita(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault(); // Enter aquí no debe firmar el documento
          irEscrita(e.currentTarget);
        }}
        className="w-16! rounded-lg border border-white/15 px-2 py-1 text-center"
      />
      <span className="px-1">de {total}</span>
      <button type="button" className={boton} disabled={pagina >= total} onClick={() => onIr(pagina + 1)} title="Siguiente" aria-label="Página siguiente">▶</button>
      <button type="button" className={boton} disabled={pagina >= total} onClick={() => onIr(total)} title="Última página" aria-label="Última página">⏭</button>
    </div>
  );
}

export function Miniaturas({ documento, pagina, onIr }: Props) {
  const lista = useRef<HTMLDivElement>(null);

  // Dejar a la vista la página elegida (sin mover el resto de la pantalla)
  useEffect(() => {
    const caja = lista.current;
    const actual = caja?.children[pagina - 1] as HTMLElement | undefined;
    if (!caja || !actual) return;
    const arriba = actual.offsetTop - caja.offsetTop;
    if (arriba < caja.scrollTop || arriba + actual.offsetHeight > caja.scrollTop + caja.clientHeight) {
      caja.scrollTop = arriba - 8;
    }
  }, [documento, pagina]);

  return (
    <div ref={lista} className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto rounded-lg bg-white/5 p-2 sm:grid-cols-6">
      {Array.from({ length: documento.numPages }, (_, i) => (
        <Miniatura key={i} documento={documento} numero={i + 1} elegida={pagina === i + 1} onIr={onIr} />
      ))}
    </div>
  );
}

function Miniatura({ documento, numero, elegida, onIr }: {
  documento: PDFDocumentProxy;
  numero: number;
  elegida: boolean;
  onIr: (pagina: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  // Se dibuja solo cuando va a verse: un PDF de cientos de páginas no se traba
  useEffect(() => {
    const lienzo = canvas.current!;
    let cancelado = false;
    const vigia = new IntersectionObserver(async ([entrada]) => {
      if (!entrada.isIntersecting) return;
      vigia.disconnect();
      try {
        const pag = await documento.getPage(numero);
        if (cancelado) return;
        const viewport = pag.getViewport({ scale: 140 / pag.getViewport({ scale: 1 }).width });
        lienzo.width = viewport.width;
        lienzo.height = viewport.height;
        await pag.render({ canvas: lienzo, viewport }).promise;
      } catch {
        /* sin dibujo queda el recuadro con su número */
      }
    }, { rootMargin: "100px" });
    vigia.observe(lienzo);
    return () => {
      cancelado = true;
      vigia.disconnect();
    };
  }, [documento, numero]);

  return (
    <button
      type="button"
      onClick={() => onIr(numero)}
      aria-label={`Ir a la página ${numero}`}
      aria-current={elegida ? "page" : undefined}
      className={`flex flex-col items-center gap-1 rounded-md p-1 ${elegida ? "bg-blue-500/30 ring-2 ring-blue-400" : "hover:bg-white/10"}`}
    >
      <canvas ref={canvas} width={140} height={198} className="h-auto w-full rounded-sm bg-white" />
      <span className="text-xs">{numero}</span>
    </button>
  );
}
