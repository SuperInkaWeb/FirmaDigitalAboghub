"use client";

import { useEffect, useState } from "react";
import Icono from "./Icono";

// Cuadro grande para elegir un PDF: con el botón o arrastrándolo encima
export default function ZonaPdf({ texto, onArchivo }: { texto: string; onArchivo: (archivo: File) => void }) {
  const [arrastrando, setArrastrando] = useState(false);

  // Si el archivo se suelta fuera del cuadro, que el navegador no lo abra
  // (se perdería lo que ya se llenó en la página)
  useEffect(() => {
    const frenar = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", frenar);
    window.addEventListener("drop", frenar);
    return () => {
      window.removeEventListener("dragover", frenar);
      window.removeEventListener("drop", frenar);
    };
  }, []);

  return (
    <label
      onDragEnter={(e) => e.preventDefault()}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastrando(true);
      }}
      onDragLeave={(e) => {
        // Pasar por encima del texto o el botón no cuenta como salir del cuadro
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastrando(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setArrastrando(false);
        const archivo = e.dataTransfer.files[0];
        if (archivo) onArchivo(archivo);
      }}
      className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center focus-within:ring-2 focus-within:ring-blue-500 hover:border-blue-400 hover:bg-blue-500/10 ${
        arrastrando ? "border-blue-400 bg-blue-500/10" : "border-white/15"
      }`}
    >
      <Icono nombre="documento" className="h-9 w-9 text-blue-300" />
      <span className="text-sm text-slate-300">Arrastra tu PDF aquí o</span>
      <span className="rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2 font-medium text-white">
        Seleccionar archivo
      </span>
      <span className="max-w-full break-all text-xs text-slate-400">{texto}</span>
      <input
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) onArchivo(archivo);
          e.target.value = ""; // permite volver a elegir el mismo archivo
        }}
        className="sr-only"
      />
    </label>
  );
}
