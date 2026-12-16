"use client";

import { useEffect, useState } from "react";
import Icono from "./Icono";

// Qué archivos se pueden elegir y qué dice el cuadro
const TIPOS = {
  pdf: { accept: "application/pdf,.pdf", texto: "Arrastra tu PDF aquí o" },
  documento: { accept: "application/pdf,.pdf,image/png,image/jpeg", texto: "Arrastra tu PDF o foto aquí o" },
  foto: { accept: "image/png,image/jpeg", texto: "Arrastra la foto de tu firma aquí o" },
};

// Cuadro grande para elegir un archivo: con el botón o arrastrándolo encima
export default function ZonaPdf({ archivo, ayuda, tipo = "pdf", onArchivo, onQuitar }: {
  archivo?: string; // nombre del archivo ya elegido y aceptado
  ayuda: string;
  tipo?: keyof typeof TIPOS;
  onArchivo: (archivo: File) => void;
  onQuitar?: () => void;
}) {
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
      className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 px-4 text-center focus-within:ring-2 focus-within:ring-blue-500 ${
        arrastrando
          ? "border-dashed border-blue-400 bg-blue-500/10"
          : archivo
            ? "border-emerald-400/60 bg-emerald-500/10"
            : "border-dashed border-white/15 hover:border-blue-400 hover:bg-blue-500/10"
      } ${archivo ? "py-5" : "py-8"}`}
    >
      {/* Va primero: así tocar el cuadro abre el selector y no el botón Eliminar */}
      <input
        type="file"
        accept={TIPOS[tipo].accept}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) onArchivo(archivo);
          e.target.value = ""; // permite volver a elegir el mismo archivo
        }}
        className="sr-only"
      />
      {archivo ? (
        <>
          <Icono nombre="listo" className="h-11 w-11 text-emerald-300" />
          <span className="text-lg font-semibold text-emerald-200">Archivo subido</span>
          <span className="max-w-full break-all font-medium">{archivo}</span>
          <span className="mt-1 flex flex-wrap justify-center gap-2">
            {/* Todo el cuadro abre el selector: este solo lo muestra como botón */}
            <span className="chip">
              <Icono nombre="repetir" />Cambiar
            </span>
            {onQuitar && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault(); // que no abra el selector de archivos
                  onQuitar();
                }}
                className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-200 hover:bg-red-500/20"
              >
                <Icono nombre="basura" />Eliminar
              </button>
            )}
          </span>
        </>
      ) : (
        <>
          <Icono nombre={tipo === "foto" ? "camara" : "documento"} className="h-9 w-9 text-blue-300" />
          <span className="text-sm text-slate-300">{TIPOS[tipo].texto}</span>
          <span className="rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2 font-medium text-white">
            Seleccionar archivo
          </span>
          <span className="max-w-full break-all text-xs text-slate-400">{ayuda}</span>
        </>
      )}
    </label>
  );
}
