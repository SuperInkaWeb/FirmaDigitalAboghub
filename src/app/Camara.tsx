"use client";

import { useEffect, useRef, useState } from "react";
import Icono from "./Icono";

// Cámara de la computadora o del celular: muestra la imagen y toma una foto
export default function Camara({
  frontal,
  onFoto,
  onCerrar,
}: {
  frontal: boolean; // true: cámara de adelante (selfie); false: la de atrás si existe
  onFoto: (foto: Blob) => void;
  onCerrar?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    let flujo: MediaStream | null = null;
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: frontal ? "user" : "environment",
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (!vigente) flujo.getTracks().forEach((t) => t.stop());
        else if (video.current) video.current.srcObject = flujo;
      } catch {
        if (vigente) setError("No se pudo abrir la cámara. Permite su uso en el navegador e inténtalo de nuevo.");
      }
    })();
    // Al cerrar, apagar la cámara
    return () => {
      vigente = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [frontal]);

  function tomar() {
    const v = video.current;
    if (!v?.videoWidth) return;
    // Máximo 1600 px: se ve bien y sube y se revisa mucho más rápido
    const escala = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(v.videoWidth * escala);
    lienzo.height = Math.round(v.videoHeight * escala);
    lienzo.getContext("2d")!.drawImage(v, 0, 0, lienzo.width, lienzo.height);
    lienzo.toBlob((b) => b && onFoto(b), "image/jpeg", 0.92);
  }

  return (
    <div className="space-y-2">
      {error ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : (
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          className={`max-h-[45dvh] w-full sm:max-h-[60vh] rounded-lg object-contain ${frontal ? "-scale-x-100" : ""}`}
        />
      )}
      <div className={`grid gap-2 ${onCerrar ? "grid-cols-2" : ""}`}>
        <button
          type="button"
          onClick={tomar}
          disabled={!!error}
          className="rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-50"
        >
          <Icono nombre="camara" />Tomar foto
        </button>
        {onCerrar && (
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}
