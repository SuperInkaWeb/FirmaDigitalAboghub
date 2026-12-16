"use client";

import { useRef, useState } from "react";
import Icono from "./Icono";
import ZonaPdf from "./ZonaPdf";
import { esFoto } from "./imagenAPdf";
import { crearTrazo, type Punto } from "./trazo";

// Firma a mano opcional: se dibuja con el mouse o el dedo, o se sube una foto.
// No se guarda: solo viaja al servidor junto con el PDF que se va a firmar.
type Modo = "ninguna" | "dibujar" | "foto";

const OPCIONES: [Modo, string, "documento" | "pluma" | "camara"][] = [
  ["ninguna", "Solo el sello", "documento"],
  ["dibujar", "Dibujar", "pluma"],
  ["foto", "Subir foto", "camara"],
];

// El doble de lo que se ve en pantalla, para que no salga pixelada en el PDF
const ANCHO = 1200;
const ALTO = 400;

export default function FirmaMano({ onCambio, onModo, conSello, onConSello }: {
  onCambio: (firma: Blob | null) => void;
  onModo: (aMano: boolean) => void; // true: se usa una firma a mano
  conSello: boolean; // junto a la firma a mano va también el sello con QR
  onConSello: (conSello: boolean) => void;
}) {
  const [modo, setModo] = useState<Modo>("ninguna");
  const [foto, setFoto] = useState(""); // nombre de la foto elegida
  const [avisoFoto, setAvisoFoto] = useState("");
  const lienzo = useRef<HTMLCanvasElement>(null);
  const trazo = useRef<ReturnType<typeof crearTrazo> | null>(null);

  function punto(e: PointerEvent): Punto {
    const caja = lienzo.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - caja.left) * ANCHO) / caja.width,
      y: ((e.clientY - caja.top) * ALTO) / caja.height,
      t: e.timeStamp,
      presion: e.pointerType === "pen" ? e.pressure : undefined,
    };
  }

  function terminar() {
    if (!trazo.current) return;
    trazo.current.terminar();
    trazo.current = null;
    lienzo.current!.toBlob((b) => onCambio(b), "image/png");
  }

  function borrar() {
    lienzo.current?.getContext("2d")!.clearRect(0, 0, ANCHO, ALTO);
    onCambio(null);
  }

  function elegirFoto(archivo: File | null) {
    const sirve = !!archivo && esFoto(archivo);
    setFoto(sirve ? archivo.name : "");
    setAvisoFoto(archivo && !sirve ? "La foto de tu firma debe ser PNG o JPG." : "");
    onCambio(sirve ? archivo : null);
  }

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">¿Cómo quieres firmar?</span>
      <div className="grid grid-cols-3 gap-2">
        {OPCIONES.map(([valor, texto, icono]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={modo === valor}
            onClick={() => {
              setModo(valor);
              onModo(valor !== "ninguna");
              elegirFoto(null);
            }}
            className={`rounded-lg border px-2 py-2 text-sm ${
              modo === valor
                ? "border-blue-400 bg-blue-500/20 text-blue-200"
                : "border-white/15 text-slate-300 hover:bg-white/10"
            }`}
          >
            <Icono nombre={icono} />
            {texto}
          </button>
        ))}
      </div>

      {modo !== "ninguna" && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={conSello}
            onChange={(e) => onConSello(e.target.checked)}
            className="h-4 w-4 accent-blue-500"
          />
          Incluir el sello con QR
        </label>
      )}

      {modo === "dibujar" && (
        <>
          <canvas
            ref={lienzo}
            width={ANCHO}
            height={ALTO}
            aria-label="Dibuja aquí tu firma"
            className="w-full cursor-crosshair touch-none rounded-lg bg-white"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              trazo.current = crearTrazo(e.currentTarget.getContext("2d")!, punto(e.nativeEvent));
            }}
            onPointerMove={(e) => {
              if (!trazo.current) return;
              // Todos los puntos intermedios que captó el equipo, para curvas más finas
              const puntos = e.nativeEvent.getCoalescedEvents?.() ?? [];
              for (const p of puntos.length ? puntos : [e.nativeEvent]) trazo.current.mover(punto(p));
            }}
            onPointerUp={terminar}
            onPointerCancel={terminar}
          />
          <button type="button" onClick={borrar} className="chip chip-gris">
            <Icono nombre="repetir" />
            Borrar y volver a dibujar
          </button>
        </>
      )}

      {modo === "foto" && (
        <>
          <ZonaPdf
            tipo="foto"
            archivo={foto || undefined}
            ayuda="PNG o JPG"
            onArchivo={elegirFoto}
            onQuitar={() => elegirFoto(null)}
          />
          {avisoFoto && <p className="text-sm text-red-300">{avisoFoto}</p>}
          <p className="text-xs text-slate-400">
            Firma con tinta oscura en una hoja blanca y tómale una foto de cerca.
          </p>
        </>
      )}
    </div>
  );
}
