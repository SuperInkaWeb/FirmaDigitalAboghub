"use client";

import { useEffect, useRef, useState } from "react";

// Dirección del backend (se define en .env.local o en Vercel)
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

const MAX_PDF_MB = 10;
const MAX_CERT_KB = 100;

type Posicion =
  | "inferior-derecha"
  | "inferior-izquierda"
  | "superior-derecha"
  | "superior-izquierda";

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

function descargar(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Inicio() {
  // La clave de acceso solo vive en memoria: al recargar la página se pide otra vez
  const [claveAcceso, setClaveAcceso] = useState<string | null>(null);
  const [vista, setVista] = useState<"firmar" | "crear">("firmar");

  const estiloPestana = (activa: boolean) =>
    `flex-1 rounded-md px-3 py-2 text-sm font-medium ${
      activa ? "bg-white shadow-sm ring-1 ring-gray-200" : "text-gray-500 hover:text-gray-700"
    }`;

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm ring-1 ring-gray-200">
        <h1 className="text-2xl font-semibold">Firma App</h1>
        <p className="mb-6 text-sm text-gray-500">
          Firma de PDF con tu certificado digital · uso interno
        </p>
        {claveAcceso ? (
          <>
            <div className="mb-6 flex gap-1 rounded-lg bg-gray-100 p-1">
              <button type="button" onClick={() => setVista("firmar")} className={estiloPestana(vista === "firmar")}>
                Firmar documento
              </button>
              <button type="button" onClick={() => setVista("crear")} className={estiloPestana(vista === "crear")}>
                No tengo certificado
              </button>
            </div>
            {vista === "firmar" ? (
              <FormularioFirma claveAcceso={claveAcceso} onSalir={() => setClaveAcceso(null)} />
            ) : (
              <CrearFirmaSimple
                claveAcceso={claveAcceso}
                onSalir={() => setClaveAcceso(null)}
                onCreada={() => setVista("firmar")}
              />
            )}
          </>
        ) : (
          <Acceso
            onEntrar={(clave) => {
              setClaveAcceso(clave);
            }}
          />
        )}
      </div>
    </main>
  );
}

function Acceso({ onEntrar }: { onEntrar: (clave: string) => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      const res = await fetch(`${API_URL}/verificar-acceso`, {
        method: "POST",
        headers: { "X-Clave-Acceso": clave },
      });
      if (!res.ok) throw new Error(await leerError(res));
      onEntrar(clave);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "No se pudo conectar con el servidor. Si está en Render, espera un minuto (se está encendiendo) y reintenta."
          : (err as Error).message,
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Clave de acceso a la app</span>
        <input
          type="password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
          autoFocus
          required
        />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <button
        type="submit"
        disabled={enviando || !clave}
        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {enviando ? "Verificando..." : "Entrar"}
      </button>
    </form>
  );
}

function FormularioFirma({
  claveAcceso,
  onSalir,
}: {
  claveAcceso: string;
  onSalir: () => void;
}) {
  const [pdf, setPdf] = useState<File | null>(null);
  const [certificado, setCertificado] = useState<File | null>(null);
  const [contrasena, setContrasena] = useState("");
  const [pagina, setPagina] = useState("0");
  const [posicion, setPosicion] = useState<Posicion>("inferior-derecha");
  const [lugar, setLugar] = useState("");
  const [error, setError] = useState("");
  const [firmando, setFirmando] = useState(false);
  const [resultado, setResultado] = useState<{
    url: string;
    nombre: string;
    firmante: string;
    simple: boolean;
  } | null>(null);

  const refCert = useRef<HTMLInputElement>(null);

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
    if (!certificado) return "Elige tu certificado (.p12 o .pfx).";
    if (!/\.(p12|pfx)$/i.test(certificado.name)) return "El certificado debe ser un archivo .p12 o .pfx";
    if (certificado.size > MAX_CERT_KB * 1024) return `El certificado supera ${MAX_CERT_KB} KB.`;
    if (!contrasena) return "Escribe la contraseña del certificado.";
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
    datos.append("certificado", certificado!);
    datos.append("contrasena", contrasena);
    datos.append("pagina", pagina);
    datos.append("posicion", posicion);
    datos.append("lugar", lugar);

    setFirmando(true);
    try {
      const res = await fetch(`${API_URL}/firmar`, {
        method: "POST",
        headers: { "X-Clave-Acceso": claveAcceso },
        body: datos,
      });
      if (res.status === 401) {
        onSalir();
        return;
      }
      if (!res.ok) throw new Error(await leerError(res));

      const archivo = await res.blob();
      const nombre = nombreDeDescarga(res, "documento_firmado.pdf");
      const firmante = decodeURIComponent(res.headers.get("X-Firmante") ?? "");
      const simple = res.headers.get("X-Tipo-Firma") === "simple";
      setResultado({ url: URL.createObjectURL(archivo), nombre, firmante, simple });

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

  const estiloCampo =
    "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
  const estiloArchivo =
    "mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:font-medium hover:file:bg-gray-200";

  return (
    <form onSubmit={firmar} className="space-y-4" autoComplete="off">
      <label className="block">
        <span className="text-sm font-medium">1. Documento PDF (máx. {MAX_PDF_MB} MB)</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => setPdf(e.target.files?.[0] ?? null)}
          className={estiloArchivo}
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium">2. Tu certificado digital (.p12 o .pfx)</span>
        <input
          ref={refCert}
          type="file"
          accept=".p12,.pfx"
          onChange={(e) => setCertificado(e.target.files?.[0] ?? null)}
          className={estiloArchivo}
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium">3. Contraseña del certificado</span>
        <input
          type="password"
          value={contrasena}
          onChange={(e) => setContrasena(e.target.value)}
          autoComplete="new-password"
          className={estiloCampo}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Página del sello</span>
          <select value={pagina} onChange={(e) => setPagina(e.target.value)} className={estiloCampo}>
            <option value="0">Última</option>
            <option value="1">Primera</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Posición</span>
          <select
            value={posicion}
            onChange={(e) => setPosicion(e.target.value as Posicion)}
            className={estiloCampo}
          >
            <option value="inferior-derecha">Abajo derecha</option>
            <option value="inferior-izquierda">Abajo izquierda</option>
            <option value="superior-derecha">Arriba derecha</option>
            <option value="superior-izquierda">Arriba izquierda</option>
          </select>
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-medium">Lugar (opcional)</span>
        <input
          type="text"
          value={lugar}
          onChange={(e) => setLugar(e.target.value)}
          placeholder="Ej.: Quito, Ecuador"
          maxLength={60}
          className={estiloCampo}
        />
      </label>

      {error && <Aviso tipo="error">{error}</Aviso>}

      <button
        type="submit"
        disabled={firmando}
        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {firmando ? "Firmando..." : "Firmar"}
      </button>

      {resultado && (
        <div className="space-y-3">
          <Aviso tipo="ok">
            Documento firmado por <b>{resultado.firmante}</b>.
          </Aviso>
          {resultado.simple && (
            <Aviso tipo="alerta">
              Esta es una <b>firma electrónica simple (no acreditada)</b>. El sello y el QR lo
              indican. No saldrá válida en FirmaEC, porque el certificado no lo emitió una entidad
              certificadora acreditada.
            </Aviso>
          )}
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
        Tu certificado y su contraseña se usan solo en memoria para firmar y no se guardan.
        La validez de la firma la da tu certificado digital, no esta app.
      </p>
      <button type="button" onClick={onSalir} className="text-xs text-gray-500 underline">
        Salir
      </button>
    </form>
  );
}

function CrearFirmaSimple({
  claveAcceso,
  onSalir,
  onCreada,
}: {
  claveAcceso: string;
  onSalir: () => void;
  onCreada: () => void;
}) {
  const [nombre, setNombre] = useState("");
  const [identificacion, setIdentificacion] = useState("");
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [repetir, setRepetir] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState("");
  const [creando, setCreando] = useState(false);
  const [creada, setCreada] = useState("");

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (contrasena.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (contrasena !== repetir) return setError("Las contraseñas no coinciden.");
    if (!acepto) return setError("Debes aceptar la declaración.");

    const datos = new FormData();
    datos.append("nombre", nombre);
    datos.append("identificacion", identificacion);
    datos.append("correo", correo);
    datos.append("contrasena", contrasena);
    datos.append("acepto", "true");

    setCreando(true);
    try {
      const res = await fetch(`${API_URL}/crear-certificado`, {
        method: "POST",
        headers: { "X-Clave-Acceso": claveAcceso },
        body: datos,
      });
      if (res.status === 401) {
        onSalir();
        return;
      }
      if (!res.ok) throw new Error(await leerError(res));
      const nombreArchivo = nombreDeDescarga(res, "firma_simple.p12");
      descargar(await res.blob(), nombreArchivo);
      setCreada(nombreArchivo);
      setContrasena("");
      setRepetir("");
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "No se pudo conectar con el servidor. Reintenta en un momento."
          : (err as Error).message,
      );
    } finally {
      setCreando(false);
    }
  }

  const estiloCampo =
    "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none";

  if (creada) {
    return (
      <div className="space-y-4">
        <Aviso tipo="ok">
          Tu firma simple se descargó como <b>{creada}</b>. Guárdala en un lugar seguro y no la
          compartas. Para firmar, úsala junto con la contraseña que acabas de crear.
        </Aviso>
        <button
          type="button"
          onClick={onCreada}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
        >
          Ir a firmar un documento
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={crear} className="space-y-4" autoComplete="off">
      <Aviso tipo="alerta">
        Esto crea una <b>firma electrónica simple, NO acreditada</b>, para quien todavía no tiene
        un certificado de una entidad certificadora. El sello y el QR dirán que es no acreditada y{" "}
        <b>no saldrá válida en FirmaEC</b>. Solo el propio titular debe crearla.
      </Aviso>

      <label className="block">
        <span className="text-sm font-medium">Nombre completo</span>
        <input
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Nombres y apellidos"
          maxLength={100}
          className={estiloCampo}
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Cédula, DNI o pasaporte</span>
        <input
          type="text"
          value={identificacion}
          onChange={(e) => setIdentificacion(e.target.value)}
          maxLength={30}
          className={estiloCampo}
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Correo (opcional)</span>
        <input
          type="email"
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          maxLength={100}
          className={estiloCampo}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Contraseña nueva</span>
          <input
            type="password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            autoComplete="new-password"
            className={estiloCampo}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Repetir contraseña</span>
          <input
            type="password"
            value={repetir}
            onChange={(e) => setRepetir(e.target.value)}
            autoComplete="new-password"
            className={estiloCampo}
            required
          />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={acepto}
          onChange={(e) => setAcepto(e.target.checked)}
          className="mt-1"
        />
        <span>
          Declaro que soy la persona cuyos datos escribí, que creo esta firma para mí y que entiendo
          que es una firma simple, no acreditada.
        </span>
      </label>

      {error && <Aviso tipo="error">{error}</Aviso>}

      <button
        type="submit"
        disabled={creando}
        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {creando ? "Creando..." : "Crear mi firma simple"}
      </button>
      <p className="text-xs leading-relaxed text-gray-500">
        La firma se crea y se descarga en tu computadora. El servidor no la guarda.
      </p>
    </form>
  );
}

function Aviso({
  tipo,
  children,
}: {
  tipo: "error" | "ok" | "alerta";
  children: React.ReactNode;
}) {
  const estilos = {
    error: "bg-red-50 text-red-700 ring-red-200",
    ok: "bg-green-50 text-green-700 ring-green-200",
    alerta: "bg-amber-50 text-amber-800 ring-amber-200",
  };
  return <div className={`rounded-lg px-3 py-2 text-sm ring-1 ${estilos[tipo]}`}>{children}</div>;
}
