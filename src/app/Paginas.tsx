"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

// Para moverse rápido por un PDF largo: botones e ir a un número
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
