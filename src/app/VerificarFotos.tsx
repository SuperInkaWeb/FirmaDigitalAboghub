"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL, leerError } from "./api";

// Verificación propia: foto del documento + selfie tomada en el momento con la cámara
const MENSAJES: Record<string, string> = {
  sin_cara_documento: "No se ve la cara en la foto del documento. Sube la parte de adelante, completa y nítida.",
  sin_cara_selfie: "No se ve bien tu cara. Acércate a la cámara y busca buena luz.",
  selfie_falsa: "La selfie parece tomada a una foto o a una pantalla. Tómala de nuevo, de frente y con buena luz.",
  rostro_distinto: "La cara de la selfie no coincide con la del documento. Inténtalo con mejor luz y sin lentes.",
  numero_no_visible: "No pudimos leer ese número en la foto del documento. Revisa el número y sube una foto más nítida.",
  nombre_no_visible: "Los nombres escritos no aparecen en el documento. Escríbelos como figuran en él.",
  no_encontrado: "No se encontró ese número de documento.",
};

const campo =
  "mt-1 w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none";
const boton =
  "w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-50";

type Props = {
  token: string;
  // Las cuentas que ya tienen nombre y número no los vuelven a escribir
  tieneDatos: boolean;
  // Largos de documento cuyo nombre se consulta solo (no hay que escribirlo)
  conNombre: number[];
  onVerificado: () => void;
};

export default function VerificarFotos({ token, tieneDatos, conNombre, onVerificado }: Props) {
  const [numero, setNumero] = useState("");
  const [nombre, setNombre] = useState("");
  const [documento, setDocumento] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<Blob | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [camara, setCamara] = useState<MediaStream | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);

  const pideNombre = !tieneDatos && numero.length >= 8 && !conNombre.includes(numero.length);

  // Conectar la cámara al recuadro y apagarla al terminar
  useEffect(() => {
    if (video.current) video.current.srcObject = camara;
    return () => camara?.getTracks().forEach((t) => t.stop());
  }, [camara]);

  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);

  async function abrirCamara() {
    setError("");
    setSelfie(null);
    setVista(null);
    try {
      setCamara(await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 } },
      }));
    } catch {
      setError("No se pudo abrir la cámara. Permite su uso en el navegador e inténtalo de nuevo.");
    }
  }

  function tomar() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const lienzo = document.createElement("canvas");
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext("2d")!.drawImage(v, 0, 0);
    lienzo.toBlob((b) => {
      if (!b) return;
      setSelfie(b);
      setVista(URL.createObjectURL(b));
      setCamara(null);
    }, "image/jpeg", 0.92);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!tieneDatos && !/^\d{8,10}$/.test(numero)) return setError("Escribe tu número de DNI o cédula.");
    if (!documento) return setError("Sube la foto de tu documento.");
    if (!selfie) return setError("Toma tu selfie.");

    const datos = new FormData();
    datos.append("numero", numero);
    datos.append("nombre", nombre);
    datos.append("documento", documento);
    datos.append("selfie", selfie, "selfie.jpg");
    setEnviando(true);
    try {
      const res = await fetch(`${API_URL}/verificar-identidad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: datos,
      });
      if (!res.ok) throw new Error(await leerError(res));
      const { estado } = await res.json();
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
      {!tieneDatos && (
        <label className="block">
          <span className="text-sm font-medium">Número de DNI o cédula</span>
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

      <label className="block">
        <span className="text-sm font-medium">Foto de tu documento (parte de adelante)</span>
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => setDocumento(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:font-medium file:text-slate-200"
        />
      </label>

      <div className="space-y-2">
        <span className="text-sm font-medium">Selfie</span>
        {camara && (
          <video ref={video} autoPlay playsInline muted className="w-full -scale-x-100 rounded-lg" />
        )}
        {vista && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vista} alt="Tu selfie" className="w-full -scale-x-100 rounded-lg" />
        )}
        <button
          type="button"
          onClick={camara ? tomar : abrirCamara}
          className="w-full rounded-lg border border-blue-400/40 bg-blue-500/10 px-4 py-2.5 text-sm font-medium text-blue-200 hover:bg-blue-500/20"
        >
          {camara ? "📸 Tomar foto" : selfie ? "Repetir selfie" : "📷 Abrir cámara"}
        </button>
      </div>

      <p className="text-xs text-slate-400">Tus fotos se almacenarán internamente.</p>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={enviando} className={boton}>
        {enviando ? "Revisando tus fotos..." : "🪪 Verificar mi identidad"}
      </button>
    </form>
  );
}
