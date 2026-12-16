"use client";

import { useEffect, useRef, useState } from "react";
import FirmaMano from "./FirmaMano";
import Link from "next/link";
import Cuenta, { type SesionCuenta } from "./Cuenta";
import ZonaPdf from "./ZonaPdf";
import UbicarFirma, { type Tamano, type Ubicacion } from "./UbicarFirma";
import { API_URL, leerError } from "./api";
import Icono from "./Icono";
import { esFoto, imagenAPdf } from "./imagenAPdf";

const MAX_PDF_MB = 10;
const MAX_CERT_KB = 100;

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

// Lee el nombre del archivo que manda el servidor (acepta tildes y ñ)
function nombreDeDescarga(res: Response, porDefecto: string): string {
  const cabecera = res.headers.get("Content-Disposition") ?? "";
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera)?.[1];
  if (utf8) return decodeURIComponent(utf8);
  return /filename="([^"]+)"/.exec(cabecera)?.[1] ?? porDefecto;
}

const estiloCampo =
  "mt-1 w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none";
const estiloArchivo =
  "mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:font-medium hover:file:bg-white/20";
const estiloBotonAzul =
  "w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-50";

export default function Inicio() {
  // Despertar el servidor apenas se abre la página (en el plan gratis de Render
  // se "duerme"): así ya está encendido cuando la persona inicia sesión.
  useEffect(() => {
    fetch(`${API_URL}/salud`).catch(() => {});
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center  p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900/70 backdrop-blur-xl p-8 shadow-2xl shadow-black/40 ring-1 ring-white/10 transition-[max-width] duration-300 has-[form]:max-w-2xl">
        <header className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-to-r from-blue-600 to-indigo-600 text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8" aria-hidden="true">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5" />
              <path d="m8.5 15 2.5 2.5 4.5-5" />
            </svg>
          </span>
          <h1 className="text-2xl font-semibold">Firma App</h1>
          <p className="text-sm text-slate-400">Firma de documentos PDF</p>
        </header>
        <Cuenta formulario={(sesion, salir) => <FormularioFirma sesion={sesion} onSalir={salir} />} />
      </div>
    </main>
  );
}

function problemaPdf(pdf: File | null): string {
  if (!pdf) return "";
  if (!pdf.name.toLowerCase().endsWith(".pdf")) return "El documento debe ser PDF, PNG o JPG.";
  if (pdf.size > MAX_PDF_MB * 1024 * 1024) return `El PDF supera ${MAX_PDF_MB} MB.`;
  return "";
}

function FormularioFirma({ sesion, onSalir }: { sesion: SesionCuenta; onSalir: () => void }) {
  // Firma simple (nombre fijo de la cuenta) o con certificado digital (.p12 / .pfx)
  const [usaCertificado, setUsaCertificado] = useState(false);

  const [pdf, setPdf] = useState<File | null>(null);
  const [certificado, setCertificado] = useState<File | null>(null);
  const [contrasena, setContrasena] = useState("");
  // El lugar viene ya escrito con el lugar habitual del firmante (se puede cambiar)
  const [lugar, setLugar] = useState("");
  const [estadoLugar, setEstadoLugar] = useState("");
  const [tamano, setTamano] = useState<Tamano>("pequeno");
  const [firmaMano, setFirmaMano] = useState<Blob | null>(null);
  const [aMano, setAMano] = useState(false);
  const [conSello, setConSello] = useState(true);
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);
  const [error, setError] = useState("");
  const [firmando, setFirmando] = useState(false);
  const [resultado, setResultado] = useState<{
    url: string;
    nombre: string;
    firmante: string;
    simple: boolean;
    codigo: string | null;
    conSello: boolean; // con firma a mano el documento no lleva QR
  } | null>(null);

  const refCert = useRef<HTMLInputElement>(null);
  // La firma a mano tal como la dejará el servidor (recortada y sin fondo)
  const [vistaFirma, setVistaFirma] = useState<{ de: Blob; url: string | null; error: string } | null>(null);
  useEffect(() => {
    if (!firmaMano) return;
    let url: string | null = null;
    let vigente = true;
    (async () => {
      try {
        const datos = new FormData();
        datos.append("firma_imagen", firmaMano, "firma");
        const res = await fetch(`${API_URL}/vista-firma`, { method: "POST", headers: sesion.cabeceras, body: datos });
        const error = res.ok ? "" : await leerError(res);
        const imagen = res.ok ? await res.blob() : null;
        if (!vigente) return;
        url = imagen && URL.createObjectURL(imagen);
        setVistaFirma({ de: firmaMano, url, error });
      } catch {
        /* sin conexión: se avisa al pulsar Firmar */
      }
    })();
    return () => {
      vigente = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [firmaMano, sesion.cabeceras]);
  const vista = vistaFirma && vistaFirma.de === firmaMano ? vistaFirma : null;
  const urlFirmaMano = vista?.url ?? null;
  const [imagenSello, setImagenSello] = useState<string | null>(null);

  // Las fotos se convierten en PDF antes de seguir
  async function elegirDocumento(archivo: File) {
    setError("");
    setUbicacion(null);
    if (!esFoto(archivo)) return setPdf(archivo);
    setPdf(null);
    try {
      setPdf(await imagenAPdf(archivo));
    } catch {
      setError("No se pudo abrir esa foto. Prueba con otra en PNG o JPG.");
    }
  }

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
        datos.append("con_certificado", String(usaCertificado));
        const res = await fetch(`${API_URL}/vista-sello`, {
          method: "POST",
          headers: sesion.cabeceras,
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
  }, [lugar, usaCertificado, sesion.cabeceras]);

  // Liberar el PDF firmado de la memoria del navegador cuando ya no se usa
  useEffect(() => {
    return () => {
      if (resultado) URL.revokeObjectURL(resultado.url);
    };
  }, [resultado]);

  function validar(): string | null {
    if (!pdf) return "Elige el PDF o la foto que quieres firmar.";
    if (problemaPdf(pdf)) return problemaPdf(pdf);
    if (aMano && !firmaMano) return "Dibuja tu firma o sube su foto (o elige «Solo el sello»).";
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
    datos.append("tamano", tamano);
    if (firmaMano) datos.append("firma_imagen", firmaMano, "firma");
    datos.append("con_sello", String(conSello));
    if (ubicacion) {
      datos.append("pagina", String(ubicacion.pagina));
      datos.append("x", ubicacion.x.toFixed(2));
      datos.append("y", ubicacion.y.toFixed(2));
    }

    setFirmando(true);
    try {
      const res = await fetch(`${API_URL}/firmar`, {
        method: "POST",
        headers: sesion.cabeceras,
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
        codigo: res.headers.get("X-Codigo-Verificacion"),
        conSello: !aMano || conSello,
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
    <form onSubmit={firmar} className="aparecer space-y-4" autoComplete="off">
      <label className="block">
        <span className="text-sm font-medium">Tipo de firma</span>
        <select
          value={usaCertificado ? "certificado" : "simple"}
          onChange={(e) => {
            setUsaCertificado(e.target.value === "certificado");
            setCertificado(null);
            setContrasena("");
          }}
          className={estiloCampo}
        >
          <option value="simple">Firma simple</option>
          <option value="certificado">Con mi certificado digital</option>
        </select>
      </label>

      {!usaCertificado && (
        <div className="rounded-lg bg-white/5 px-4 py-3 ring-1 ring-white/10">
          <p className="text-xs text-slate-400">Firmarás como</p>
          <p className="font-semibold">{sesion.firmante.nombre}</p>
          <p className="text-sm text-slate-300">{sesion.firmante.identificacion}</p>
        </div>
      )}

      <div className="space-y-1">
        <span className="text-sm font-medium">Documento PDF o foto</span>
        <ZonaPdf
          archivo={problemaPdf(pdf) ? undefined : pdf?.name}
          ayuda={problemaPdf(pdf) || `PDF, PNG o JPG. Máximo ${MAX_PDF_MB} MB. La foto se convierte en PDF.`}
          tipo="documento"
          onArchivo={elegirDocumento}
          onQuitar={() => {
            setPdf(null);
            setUbicacion(null);
          }}
        />
      </div>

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
          className="chip chip-turquesa mt-2 w-full"
        >
          <Icono nombre="ubicacion" />Detectar mi ubicación
        </button>
        {estadoLugar && <span className="block text-xs text-slate-400">{estadoLugar}</span>}
      </label>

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

      <FirmaMano
        onCambio={(f) => {
          setFirmaMano(f);
          setError(""); // quita el aviso de "falta la firma"
        }}
        onModo={setAMano}
        conSello={conSello}
        onConSello={setConSello}
      />
      {vista?.error && <p className="text-sm text-red-300">{vista.error}</p>}

      {pdf && (
        <UbicarFirma
          archivo={pdf}
          imagenSello={imagenSello}
          imagenFirma={urlFirmaMano}
          aMano={aMano}
          conSello={conSello}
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
            {resultado.codigo && (
              <>
                {" "}{resultado.conSello
                  ? "Cualquiera puede comprobarlo escaneando el QR."
                  : "Se puede comprobar subiendo el PDF en «Verificar un documento»."}
                <Link href={`/verificar/${resultado.codigo}`} target="_blank" className="chip chip-verde mt-2 w-full">
                  <Icono nombre="buscar" />
                  Ver la comprobación
                </Link>
              </>
            )}
          </Aviso>
          <a
            href={resultado.url}
            download={resultado.nombre}
            className="block w-full rounded-lg bg-linear-to-r from-emerald-600 to-green-600 px-4 py-2.5 text-center font-medium text-white hover:brightness-110"
          >
            Descargar {resultado.nombre}
          </a>
        </div>
      )}

      <p className="text-xs leading-relaxed text-slate-400">
        {usaCertificado
          ? "Tu certificado y su contraseña se usan solo en memoria para firmar y no se guardan. La validez de la firma la da tu certificado digital, no esta app."
          : "Firma electrónica simple (no acreditada). La fecha y la hora se ponen solas al firmar."}
      </p>
    </form>
  );
}

function Aviso({ tipo, children }: { tipo: "error" | "ok"; children: React.ReactNode }) {
  const estilo =
    tipo === "error"
      ? "bg-red-500/10 text-red-300 ring-red-400/30"
      : "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30";
  return <div className={`rounded-lg px-3 py-2 text-sm ring-1 ${estilo}`}>{children}</div>;
}
