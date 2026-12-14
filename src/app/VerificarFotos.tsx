"use client";

import { useEffect, useMemo, useState } from "react";
import { API_URL, leerError } from "./api";
import Camara from "./Camara";
import Icono from "./Icono";

// Verificación propia: foto del documento (cámara o archivo) + selfie con la cámara
const MENSAJES: Record<string, string> = {
  sin_cara_documento: "No se ve la cara en la foto del documento. Sube la parte de adelante, completa y nítida.",
  sin_cara_selfie: "No se ve bien tu cara. Acércate a la cámara y busca buena luz.",
  selfie_falsa: "La selfie parece tomada a una foto o a una pantalla. Tómala de nuevo, de frente y con buena luz.",
  rostro_distinto: "La cara de la selfie no coincide con la del documento. Inténtalo con mejor luz y sin lentes.",
  numero_no_visible: "No pudimos leer ese número en la foto del documento. Revisa el número y sube una foto más nítida.",
  nombre_no_visible: "Los nombres escritos no aparecen en el documento. Escríbelos como figuran en él.",
  no_encontrado: "No se encontró ese número de documento.",
  numero_no_leido: "No pudimos leer el número del documento. Repite la foto, más cerca y sin reflejos, o escríbelo abajo.",
  nombre_no_leido: "No pudimos leer tu nombre. Repite la foto más nítida o escríbelo abajo.",
};

const campo =
  "mt-1 w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none";
const boton =
  "w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-50";

const botonCamara =
  "w-full rounded-lg border border-blue-400/40 bg-blue-500/10 px-4 py-2.5 text-sm font-medium text-blue-200 hover:bg-blue-500/20";

// Dirección temporal para mostrar una foto que está solo en el navegador
function useVista(foto: Blob | null): string | null {
  const url = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

type Props = {
  // Sesión de la cuenta, o el código del QR cuando se abre en el celular
  cabeceras: Record<string, string>;
  // Las cuentas que ya tienen nombre y número no los vuelven a escribir
  tieneDatos: boolean;
  onVerificado: () => void;
};

export default function VerificarFotos({ cabeceras, tieneDatos, onVerificado }: Props) {
  const [numero, setNumero] = useState("");
  const [nombre, setNombre] = useState("");
  const [documento, setDocumento] = useState<Blob | null>(null);
  const [selfie, setSelfie] = useState<Blob | null>(null);
  // Solo una cámara abierta a la vez
  const [camara, setCamara] = useState<"documento" | "selfie" | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  // Los campos solo aparecen si no se pudo leer el documento
  const [pideNumero, setPideNumero] = useState(false);
  const [pideNombre, setPideNombre] = useState(false);

  const vistaDocumento = useVista(documento);
  const vistaSelfie = useVista(selfie);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!documento) return setError("Sube la foto de tu documento.");
    if (!selfie) return setError("Toma tu selfie.");

    const datos = new FormData();
    datos.append("numero", numero);
    datos.append("nombre", nombre);
    datos.append("documento", documento, "documento.jpg");
    datos.append("selfie", selfie, "selfie.jpg");
    setEnviando(true);
    try {
      const res = await fetch(`${API_URL}/verificar-identidad`, {
        method: "POST",
        headers: cabeceras,
        body: datos,
      });
      if (!res.ok) throw new Error(await leerError(res));
      const { estado, numero: leido } = await res.json();
      if (estado === "numero_no_leido") setPideNumero(true);
      if (estado === "nombre_no_leido") {
        setPideNombre(true);
        setNumero(leido);
      }
      if (estado === "verificado") onVerificado();
      else setError(MENSAJES[estado] ?? "No se pudo verificar. Inténtalo de nuevo.");
    } catch (err) {
      setError(err instanceof TypeError ? "No se pudo conectar con el servidor. Reintenta en un momento." : (err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      {!tieneDatos && pideNumero && (
        <label className="block">
          <span className="text-sm font-medium">DNI de Perú (8 números) o cédula de Ecuador (10)</span>
          <input
            inputMode="numeric"
            value={numero}
            onChange={(e) => setNumero(e.target.value.replace(/\D/g, ""))}
            maxLength={10}
            className={campo}
          />
        </label>
      )}
      {pideNombre && (
        <label className="block">
          <span className="text-sm font-medium">Nombres y apellidos (como en el documento)</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} className={campo} />
        </label>
      )}

      <div className="space-y-2">
        <span className="text-sm font-medium">Foto de tu documento (parte de adelante)</span>
        {camara === "documento" ? (
          <Camara
            frontal={false}
            onFoto={(f) => {
              setDocumento(f);
              setCamara(null);
            }}
            onCerrar={() => setCamara(null)}
          />
        ) : (
          <>
            {vistaDocumento && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={vistaDocumento} alt="Tu documento" className="w-full rounded-lg" />
            )}
            <button type="button" onClick={() => setCamara("documento")} className={botonCamara}>
              <Icono nombre="camara" />
              {documento ? "Repetir con la cámara" : "Tomar foto del documento"}
            </button>
            <label className="block text-xs text-slate-400">
              O sube una foto que ya tengas:
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => setDocumento(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:font-medium file:text-slate-200"
              />
            </label>
          </>
        )}
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">Selfie</span>
        {camara === "selfie" ? (
          <Camara
            frontal
            onFoto={(f) => {
              setSelfie(f);
              setCamara(null);
            }}
            onCerrar={() => setCamara(null)}
          />
        ) : (
          <>
            {vistaSelfie && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={vistaSelfie} alt="Tu selfie" className="w-full -scale-x-100 rounded-lg" />
            )}
            <button type="button" onClick={() => setCamara("selfie")} className={botonCamara}>
              <Icono nombre="camara" />
              {selfie ? "Repetir selfie" : "Tomar selfie"}
            </button>
          </>
        )}
      </div>

      <p className="text-xs text-slate-400">Tus fotos se almacenarán internamente.</p>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={enviando} className={boton}>
        <Icono nombre="identidad" />
        {enviando ? "Revisando tus fotos..." : "Verificar mi identidad"}
      </button>
    </form>
  );
}
