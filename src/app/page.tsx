"use client";

import { useEffect, useRef, useState } from "react";
import UbicarFirma, { type Tamano, type Ubicacion } from "./UbicarFirma";

// Dirección del backend (se define en .env.local o en Vercel)
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

const MAX_PDF_MB = 10;
const MAX_CERT_KB = 100;

type Firmante = { nombre: string; identificacion: string; lugar?: string };

// Sesión: la clave y, si es un firmante registrado, sus datos (nombre fijo)
type Sesion = { clave: string; firmante: Firmante | null };

// Pregunta al navegador dónde está la persona (pide permiso) y convierte
// las coordenadas en "Ciudad, País" con OpenStreetMap (servicio gratuito).
function obtenerCoordenadas(): Promise<GeolocationCoordinates> {
  return new Promise((resolver, rechazar) => {
    if (!navigator.geolocation) return rechazar(new Error("sin geolocalización"));
    navigator.geolocation.getCurrentPosition((p) => resolver(p.coords), rechazar, {
      timeout: 15000,
      maximumAge: 10 * 60 * 1000,
    });
  });
}

async function detectarCiudad(): Promise<string> {
  const { latitude, longitude } = await obtenerCoordenadas();
  const url =
    "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=es" +
    `&lat=${latitude.toFixed(3)}&lon=${longitude.toFixed(3)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("sin respuesta del mapa");
  const d = (await res.json())?.address ?? {};
  const ciudad = d.city ?? d.town ?? d.village ?? d.municipality ?? d.county ?? d.state;
  const lugar = [ciudad, d.country].filter(Boolean).join(", ");
  if (!lugar) throw new Error("lugar desconocido");
  return lugar.slice(0, 60);
}

async function leerError(res: Response): Promise<string> {
  try {
    const datos = await res.json();
    if (typeof datos?.detail === "string") return datos.detail;
  } catch {
    /* respuesta sin JSON */
  }
  return `Error ${res.status}`;
}

// Lee el nombre del archivo que manda el servidor (acepta tildes y ñ)
function nombreDeDescarga(res: Response, porDefecto: string): string {
  const cabecera = res.headers.get("Content-Disposition") ?? "";
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera)?.[1];
  if (utf8) return decodeURIComponent(utf8);
  return /filename="([^"]+)"/.exec(cabecera)?.[1] ?? porDefecto;
}

const estiloCampo =
  "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
const estiloArchivo =
  "mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:font-medium hover:file:bg-gray-200";
const estiloBotonAzul =
  "w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50";

export default function Inicio() {
  // La sesión solo vive en memoria: al recargar la página se pide la clave otra vez
  const [sesion, setSesion] = useState<Sesion | null>(null);

  // Despertar el servidor apenas se abre la página (en el plan gratis de Render
  // se "duerme"): así ya está encendido cuando la persona termina de escribir la clave.
  useEffect(() => {
    fetch(`${API_URL}/salud`).catch(() => {});
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-gray-200">
        <h1 className="text-2xl font-semibold">Firma App</h1>
        <p className="mb-6 text-sm text-gray-500">Firma de documentos PDF · uso interno</p>
        {sesion ? (
          <FormularioFirma sesion={sesion} onSalir={() => setSesion(null)} />
        ) : (
          <Acceso onEntrar={setSesion} />
        )}
      </div>
    </main>
  );
}

function Acceso({ onEntrar }: { onEntrar: (sesion: Sesion) => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  // true si el servidor tarda (se está despertando): se muestra "Abriendo la aplicación..."
  const [lento, setLento] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    setLento(false);
    const aviso = setTimeout(() => setLento(true), 2000);
    const limite = Date.now() + 120_000; // esperar hasta 2 minutos a que despierte
    try {
      for (;;) {
        let res: Response | null = null;
        try {
          res = await fetch(`${API_URL}/verificar-acceso`, {
            method: "POST",
            headers: { "X-Clave-Acceso": clave },
          });
        } catch {
          res = null; // el servidor aún no responde: se reintenta
        }
        // Mientras se enciende, Render puede responder 502/503/504: reintentar
        const despertando = res === null || [502, 503, 504].includes(res.status);
        if (despertando) {
          if (Date.now() > limite) {
            throw new Error("La aplicación no respondió. Revisa tu internet y vuelve a intentar.");
          }
          setLento(true);
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        if (!res!.ok) throw new Error(await leerError(res!));
        const datos = await res!.json();
        onEntrar({ clave, firmante: datos.firmante ?? null });
        return;
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      clearTimeout(aviso);
      setEnviando(false);
      setLento(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Clave de acceso</span>
        <input
          type="password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className={estiloCampo}
          autoFocus
          required
        />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <button type="submit" disabled={enviando || !clave} className={estiloBotonAzul}>
        {enviando ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            {lento ? "Abriendo la aplicación..." : "Verificando..."}
          </span>
        ) : (
          "Entrar"
        )}
      </button>
      {enviando && lento && (
        <p className="text-center text-sm text-gray-500">
          Conectando con la aplicación. La primera vez puede tardar hasta un minuto, no cierres la
          página.
        </p>
      )}
    </form>
  );
}

function FormularioFirma({ sesion, onSalir }: { sesion: Sesion; onSalir: () => void }) {
  // Firmante registrado: firma simple con su nombre fijo, sin certificado.
  // Clave general: firma con un certificado digital (.p12 / .pfx).
  const usaCertificado = sesion.firmante === null;

  const [pdf, setPdf] = useState<File | null>(null);
  const [certificado, setCertificado] = useState<File | null>(null);
  const [contrasena, setContrasena] = useState("");
  // El lugar viene ya escrito con el lugar habitual del firmante (se puede cambiar)
  const [lugar, setLugar] = useState(sesion.firmante?.lugar ?? "");
  const [estadoLugar, setEstadoLugar] = useState("");
  const [razon, setRazon] = useState("");
  const [tamano, setTamano] = useState<Tamano>("pequeno");
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);
  const [error, setError] = useState("");
  const [firmando, setFirmando] = useState(false);
  const [resultado, setResultado] = useState<{
    url: string;
    nombre: string;
    firmante: string;
    simple: boolean;
  } | null>(null);

  const refCert = useRef<HTMLInputElement>(null);
  const [imagenSello, setImagenSello] = useState<string | null>(null);

  async function usarMiUbicacion() {
    setEstadoLugar("Buscando tu ubicación...");
    try {
      setLugar(await detectarCiudad());
      setEstadoLugar("Lugar detectado automáticamente.");
    } catch {
      setEstadoLugar("No se pudo detectar la ubicación. Escribe el lugar a mano.");
    }
  }

  // Al abrir: intentar detectar el lugar real donde se firma
  useEffect(() => {
    let vigente = true;
    detectarCiudad()
      .then((ciudad) => {
        if (!vigente) return;
        setLugar(ciudad);
        setEstadoLugar("Lugar detectado automáticamente.");
      })
      .catch(() => {
        if (vigente) setEstadoLugar("");
      });
    return () => {
      vigente = false;
    };
  }, []);

  // Pedir al servidor la imagen real del sello (se actualiza si cambia el lugar)
  useEffect(() => {
    let url: string | null = null;
    const espera = setTimeout(async () => {
      try {
        const datos = new FormData();
        datos.append("lugar", lugar);
        const res = await fetch(`${API_URL}/vista-sello`, {
          method: "POST",
          headers: { "X-Clave-Acceso": sesion.clave },
          body: datos,
        });
        if (!res.ok) return;
        url = URL.createObjectURL(await res.blob());
        setImagenSello(url);
      } catch {
        /* sin vista previa: se muestra un recuadro simple */
      }
    }, 400);
    return () => {
      clearTimeout(espera);
      if (url) URL.revokeObjectURL(url);
    };
  }, [lugar, sesion.clave]);

  // Liberar el PDF firmado de la memoria del navegador cuando ya no se usa
  useEffect(() => {
    return () => {
      if (resultado) URL.revokeObjectURL(resultado.url);
    };
  }, [resultado]);

  function validar(): string | null {
    if (!pdf) return "Elige el PDF que quieres firmar.";
    if (!pdf.name.toLowerCase().endsWith(".pdf")) return "El documento debe ser un archivo .pdf";
    if (pdf.size > MAX_PDF_MB * 1024 * 1024) return `El PDF supera ${MAX_PDF_MB} MB.`;
    if (usaCertificado) {
      if (!certificado) return "Elige tu certificado (.p12 o .pfx).";
      if (!/\.(p12|pfx)$/i.test(certificado.name)) return "El certificado debe ser un archivo .p12 o .pfx";
      if (certificado.size > MAX_CERT_KB * 1024) return `El certificado supera ${MAX_CERT_KB} KB.`;
      if (!contrasena) return "Escribe la contraseña del certificado.";
    }
    return null;
  }

  async function firmar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const problema = validar();
    if (problema) {
      setError(problema);
      return;
    }
    if (resultado) {
      URL.revokeObjectURL(resultado.url);
      setResultado(null);
    }

    const datos = new FormData();
    datos.append("pdf", pdf!);
    if (usaCertificado) {
      datos.append("certificado", certificado!);
      datos.append("contrasena", contrasena);
    }
    datos.append("lugar", lugar);
    datos.append("razon", razon);
    datos.append("tamano", tamano);
    if (ubicacion) {
      datos.append("pagina", String(ubicacion.pagina));
      datos.append("x", ubicacion.x.toFixed(2));
      datos.append("y", ubicacion.y.toFixed(2));
    }

    setFirmando(true);
    try {
      const res = await fetch(`${API_URL}/firmar`, {
        method: "POST",
        headers: { "X-Clave-Acceso": sesion.clave },
        body: datos,
      });
      if (res.status === 401) {
        onSalir();
        return;
      }
      if (!res.ok) throw new Error(await leerError(res));

      const archivo = await res.blob();
      setResultado({
        url: URL.createObjectURL(archivo),
        nombre: nombreDeDescarga(res, "documento_firmado.pdf"),
        firmante: decodeURIComponent(res.headers.get("X-Firmante") ?? ""),
        simple: res.headers.get("X-Tipo-Firma") === "simple",
      });

      // Por seguridad: olvidar la contraseña y el certificado después de firmar
      setContrasena("");
      setCertificado(null);
      if (refCert.current) refCert.current.value = "";
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "No se pudo conectar con el servidor. Reintenta en un momento."
          : (err as Error).message,
      );
    } finally {
      setFirmando(false);
    }
  }

  return (
    <form onSubmit={firmar} className="space-y-4" autoComplete="off">
      {sesion.firmante && (
        <div className="rounded-lg bg-gray-50 px-4 py-3 ring-1 ring-gray-200">
          <p className="text-xs text-gray-500">Firmarás como</p>
          <p className="font-semibold">{sesion.firmante.nombre}</p>
          <p className="text-sm text-gray-600">{sesion.firmante.identificacion}</p>
        </div>
      )}

      <label className="block">
        <span className="text-sm font-medium">Documento PDF (máx. {MAX_PDF_MB} MB)</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => setPdf(e.target.files?.[0] ?? null)}
          className={estiloArchivo}
        />
      </label>

      {usaCertificado && (
        <>
          <label className="block">
            <span className="text-sm font-medium">Tu certificado digital (.p12 o .pfx)</span>
            <input
              ref={refCert}
              type="file"
              accept=".p12,.pfx"
              onChange={(e) => setCertificado(e.target.files?.[0] ?? null)}
              className={estiloArchivo}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Contraseña del certificado</span>
            <input
              type="password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              autoComplete="new-password"
              className={estiloCampo}
            />
          </label>
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Lugar</span>
          <input
            type="text"
            value={lugar}
            onChange={(e) => setLugar(e.target.value)}
            placeholder="Ej.: Quito, Ecuador"
            maxLength={60}
            className={estiloCampo}
          />
          <button
            type="button"
            onClick={usarMiUbicacion}
            className="mt-1 text-xs text-blue-600 underline"
          >
            📍 Detectar mi ubicación
          </button>
          {estadoLugar && <span className="block text-xs text-gray-500">{estadoLugar}</span>}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Motivo (opcional)</span>
          <input
            type="text"
            value={razon}
            onChange={(e) => setRazon(e.target.value)}
            placeholder="Ej.: Evaluación"
            maxLength={80}
            className={estiloCampo}
          />
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-medium">Tamaño de la firma</span>
        <select
          value={tamano}
          onChange={(e) => setTamano(e.target.value as Tamano)}
          className={estiloCampo}
        >
          <option value="pequeno">Pequeña</option>
          <option value="mediano">Mediana</option>
          <option value="grande">Grande</option>
        </select>
      </label>

      {pdf && (
        <UbicarFirma
          archivo={pdf}
          imagenSello={imagenSello}
          tamano={tamano}
          onCambio={setUbicacion}
        />
      )}

      {error && <Aviso tipo="error">{error}</Aviso>}

      <button type="submit" disabled={firmando} className={estiloBotonAzul}>
        {firmando ? "Firmando..." : "Firmar"}
      </button>

      {resultado && (
        <div className="space-y-3">
          <Aviso tipo="ok">
            Documento firmado por <b>{resultado.firmante}</b>.
          </Aviso>
          <a
            href={resultado.url}
            download={resultado.nombre}
            className="block w-full rounded-lg bg-green-600 px-4 py-2.5 text-center font-medium text-white hover:bg-green-700"
          >
            Descargar {resultado.nombre}
          </a>
        </div>
      )}

      <p className="text-xs leading-relaxed text-gray-500">
        {usaCertificado
          ? "Tu certificado y su contraseña se usan solo en memoria para firmar y no se guardan. La validez de la firma la da tu certificado digital, no esta app."
          : "Firma electrónica simple (no acreditada). La fecha y la hora se ponen solas al firmar."}
      </p>
      <button type="button" onClick={onSalir} className="text-xs text-gray-500 underline">
        Salir
      </button>
    </form>
  );
}

function Aviso({ tipo, children }: { tipo: "error" | "ok"; children: React.ReactNode }) {
  const estilo =
    tipo === "error"
      ? "bg-red-50 text-red-700 ring-red-200"
      : "bg-green-50 text-green-700 ring-green-200";
  return <div className={`rounded-lg px-3 py-2 text-sm ring-1 ${estilo}`}>{children}</div>;
}
