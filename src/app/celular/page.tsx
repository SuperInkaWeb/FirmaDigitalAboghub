"use client";

import { useEffect, useState } from "react";
import { API_URL, leerError } from "../api";
import VerificarFotos from "../VerificarFotos";

// Lo que abre el QR en el celular: solo sirve para tomar las fotos de la cuenta
// que creó el enlace, sin iniciar sesión, durante 15 minutos.
type Info = { correo: string; tiene_datos: boolean; con_nombre: number[] };

export default function Celular() {
  const [enlace, setEnlace] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);

  useEffect(() => {
    // Va después de "#" para que no quede en los registros de ningún servidor
    const codigo = window.location.hash.slice(1);
    (async () => {
      try {
        const res = await fetch(`${API_URL}/verificar-identidad/enlace`, {
          headers: { "X-Enlace": codigo },
        });
        if (!res.ok) throw new Error(await leerError(res));
        setEnlace(codigo);
        setInfo(await res.json());
      } catch (err) {
        setError(err instanceof TypeError ? "No se pudo conectar. Recarga la página." : (err as Error).message);
      }
    })();
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-slate-900/70 p-6 shadow-2xl shadow-black/40 ring-1 ring-white/10 backdrop-blur-xl">
        <h1 className="text-center text-xl font-semibold">Verificación de identidad</h1>
        {error && <p className="text-sm text-red-300">{error}</p>}
        {!info && !error && <p className="text-sm text-slate-400">Cargando...</p>}
        {listo && (
          <p className="rounded-lg bg-emerald-500/10 px-3 py-3 text-center text-emerald-200 ring-1 ring-emerald-400/30">
            ✅ Listo. Vuelve a tu computadora.
          </p>
        )}
        {info && !listo && (
          <>
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-400/30">
              Vas a verificar la cuenta <b>{info.correo}</b>. Si no es tuya, cierra esta página.
            </p>
            <VerificarFotos
              cabeceras={{ "X-Enlace": enlace }}
              tieneDatos={info.tiene_datos}
              conNombre={info.con_nombre}
              onVerificado={() => setListo(true)}
            />
          </>
        )}
      </div>
    </main>
  );
}
