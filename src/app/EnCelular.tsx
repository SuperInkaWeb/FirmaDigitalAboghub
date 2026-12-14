"use client";

import { useEffect, useState } from "react";
import { API_URL, leerError } from "./api";
import Icono from "./Icono";

// En la computadora: un QR para tomar las fotos con el celular. Mientras está
// en pantalla se pregunta si ya terminó.
export default function EnCelular({ token, onVerificado }: { token: string; onVerificado: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function pedirQr() {
    setError("");
    try {
      const res = await fetch(`${API_URL}/verificar-identidad/enlace`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await leerError(res));
      setQr((await res.json()).qr);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (!qr) return;
    const revisar = async () => {
      const res = await fetch(`${API_URL}/verificar-dni/estado`, {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      if (res?.ok && (await res.json()).estado === "verificado") onVerificado();
    };
    const cada = setInterval(revisar, 4000);
    // El enlace dura 15 minutos
    const fin = setTimeout(() => setQr(null), 15 * 60 * 1000);
    return () => {
      clearInterval(cada);
      clearTimeout(fin);
    };
  }, [qr, token, onVerificado]);

  return (
    <div className="hidden space-y-2 text-center sm:block">
      {qr ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Código QR para seguir en el celular" className="mx-auto w-48 rounded-lg bg-white p-2" />
          <p className="text-sm text-slate-300">
            Escanéalo con la cámara de tu celular. Cuando termines, esta pantalla se actualiza sola.
          </p>
        </>
      ) : (
        <button
          type="button"
          onClick={pedirQr}
          className="w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110"
        >
          <Icono nombre="celular" />Tomar las fotos con mi celular
        </button>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <p className="text-xs text-slate-400">o hazlo aquí, en la computadora:</p>
    </div>
  );
}
