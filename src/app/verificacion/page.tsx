"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL, leerError } from "../api";
import Camara from "../Camara";
import Icono from "../Icono";

// Verificación paso a paso: documento por delante y por detrás, selfie y listo. Se abre desde la
// cuenta o escaneando el QR con el celular (sin iniciar sesión, 15 minutos).
type Info = { correo: string; tiene_datos: boolean; estado: string; qr: string };

// Países admitidos (los mismos que PAISES en backend/identidad.py)
const PAISES = [
  { codigo: "EC", nombre: "Ecuador", documento: "cédula de Ecuador" },
  { codigo: "PE", nombre: "Perú", documento: "DNI de Perú" },
  { codigo: "CO", nombre: "Colombia", documento: "cédula de Colombia" },
  { codigo: "AR", nombre: "Argentina", documento: "DNI de Argentina" },
];

const MENSAJES: Record<string, string> = {
  sin_cara_documento: "No se ve la cara en la foto del documento. Toma la parte de adelante, completa y nítida.",
  sin_cara_selfie: "No se ve bien tu cara. Acércate a la cámara y busca buena luz.",
  selfie_falsa: "La selfie parece tomada a una foto o a una pantalla. Tómala de nuevo, de frente y con buena luz.",
  rostro_distinto: "La cara de la selfie no coincide con la del documento. Prueba con mejor luz y sin lentes.",
  reverso_es_frente: "En el segundo paso toma la parte de atrás del documento, no la de adelante.",
  reverso_ilegible: "No se lee la parte de atrás del documento. Tómala de cerca y sin reflejos.",
  numero_no_leido: "No pudimos leer el número del documento. Escríbelo, o repite las fotos.",
  nombre_no_leido: "No pudimos leer tu nombre. Escríbelo como está en el documento, o repite las fotos.",
  numero_no_visible: "Ese número no se ve en la foto del documento. Repite las fotos, más cerca y sin reflejos.",
  nombre_no_visible: "Ese nombre no aparece en el documento. Escríbelo como figura en él.",
  pais_distinto: "No pudimos confirmar que el documento sea del país que elegiste. Revisa el país, o repite la foto completa y nítida.",
  no_encontrado: "No se encontró ese número de documento.",
};

const boton =
  "w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-50";
const campo =
  "w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none";

// Animación mientras el servidor revisa las fotos
function Revisando() {
  return (
    <div role="status" className="space-y-4 py-2">
      <div className="relative mx-auto h-20 w-20">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-r-violet-500 border-t-blue-400" />
        <span className="absolute inset-2 animate-ping rounded-full bg-blue-500/20" />
        <span className="absolute inset-3 flex items-center justify-center rounded-full bg-linear-to-br from-blue-600 to-violet-600 text-white">
          <Icono nombre="identidad" className="h-7 w-7" />
        </span>
      </div>
      <div>
        <p className="font-semibold">Revisando tus fotos</p>
        <p className="text-sm text-slate-400">Documento, rostro y datos. Puede tardar hasta un minuto.</p>
      </div>
      <div className="barra-fluida h-2 overflow-hidden rounded-full bg-white/10" />
    </div>
  );
}

export default function Verificacion() {
  const [codigo, setCodigo] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [desdeQr, setDesdeQr] = useState(false);
  const [verQr, setVerQr] = useState(false);
  const [pais, setPais] = useState("");
  const [documento, setDocumento] = useState<Blob | null>(null);
  const [reverso, setReverso] = useState<Blob | null>(null);
  const [selfie, setSelfie] = useState<Blob | null>(null);
  const [numero, setNumero] = useState("");
  const [nombre, setNombre] = useState("");
  const [falta, setFalta] = useState<"numero" | "nombre" | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const inicio = useRef(false);

  const consultar = useCallback(async (valor: string) => {
    const res = await fetch(`${API_URL}/verificar-identidad/enlace`, { headers: { "X-Enlace": valor } });
    if (!res.ok) throw new Error(await leerError(res));
    const datos: Info = await res.json();
    setInfo(datos);
    if (datos.estado === "verificado") setListo(true);
  }, []);

  useEffect(() => {
    if (inicio.current) return;
    inicio.current = true;
    // El código va después de "#" para que no quede en los registros de ningún servidor
    const valor = window.location.hash.slice(1);
    setDesdeQr(new URLSearchParams(window.location.search).get("desde") === "qr");
    setCodigo(valor);
    consultar(valor).catch((e) =>
      setError(e instanceof TypeError ? "No se pudo conectar. Recarga la página." : (e as Error).message),
    );
  }, [consultar]);

  // Mientras el QR está en pantalla: ¿ya se terminó en el celular?
  useEffect(() => {
    if (!verQr || listo) return;
    const cada = setInterval(() => consultar(codigo).catch(() => {}), 4000);
    return () => clearInterval(cada);
  }, [verQr, listo, codigo, consultar]);

  // Al terminar en este mismo equipo, volver solo a la cuenta
  useEffect(() => {
    if (!listo || desdeQr) return;
    const espera = setTimeout(() => window.location.assign("/"), 1800);
    return () => clearTimeout(espera);
  }, [listo, desdeQr]);

  async function enviar(foto: Blob, cara: Blob) {
    setError("");
    setEnviando(true);
    const datos = new FormData();
    datos.append("pais", pais);
    datos.append("numero", numero);
    datos.append("nombre", nombre);
    datos.append("documento", foto, "documento.jpg");
    datos.append("reverso", reverso!, "reverso.jpg");
    datos.append("selfie", cara, "selfie.jpg");
    try {
      const res = await fetch(`${API_URL}/verificar-identidad`, {
        method: "POST",
        headers: { "X-Enlace": codigo },
        body: datos,
      });
      if (!res.ok) throw new Error(await leerError(res));
      const respuesta = await res.json();
      if (respuesta.estado === "verificado") return setListo(true);
      if (respuesta.estado === "numero_no_leido") setFalta("numero");
      if (respuesta.estado === "nombre_no_leido") {
        setFalta("nombre");
        setNumero(respuesta.numero);
      }
      setError(MENSAJES[respuesta.estado] ?? "No se pudo verificar. Inténtalo de nuevo.");
    } catch (e) {
      setError(e instanceof TypeError ? "No se pudo conectar. Inténtalo de nuevo." : (e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function repetir() {
    setDocumento(null);
    setReverso(null);
    setSelfie(null);
    setFalta(null);
    setNumero("");
    setNombre("");
    setError("");
  }

  const elegido = PAISES.find((p) => p.codigo === pais);
  const paso = !documento ? 1 : !reverso ? 2 : !selfie ? 3 : 4;

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-slate-900/70 p-6 text-center shadow-2xl shadow-black/40 ring-1 ring-white/10 backdrop-blur-xl">
        {listo ? (
          <p className="rounded-lg bg-emerald-500/10 px-3 py-6 text-emerald-200 ring-1 ring-emerald-400/30">
            ✅ Identidad verificada.
            <span className="mt-1 block text-sm">
              {desdeQr ? "Ya puedes volver a tu computadora." : "Volviendo a tu cuenta..."}
            </span>
          </p>
        ) : !info ? (
          <p className="text-sm text-slate-400">{error || "Cargando..."}</p>
        ) : verQr ? (
          <>
            <h1 className="text-xl font-semibold">Escanea con tu celular</h1>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.qr} alt="Código QR" className="mx-auto w-52 rounded-lg bg-white p-2" />
            <p className="text-xs text-slate-400">No compartas este código. Esta pantalla se actualiza sola.</p>
            <button type="button" onClick={() => setVerQr(false)} className="chip w-full">
              <Icono nombre="camara" />
              Usar la cámara de este equipo
            </button>
          </>
        ) : !elegido ? (
          <>
            <div>
              <h1 className="text-xl font-semibold">¿De qué país es tu documento?</h1>
              <p className="text-sm text-slate-400">Elige el país que emitió tu cédula o DNI.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PAISES.map((p) => (
                <button key={p.codigo} type="button" onClick={() => setPais(p.codigo)} className="chip w-full">
                  {p.nombre}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-xl font-semibold">
                {["Foto de tu documento", "Ahora por detrás", "Ahora tu selfie", "Revisión"][paso - 1]}
              </h1>
              <p className="text-sm text-slate-400">
                {[`Paso 1 de 3 · ${elegido.documento}, por delante`, "Paso 2 de 3 · dale la vuelta a tu documento",
                  "Paso 3 de 3 · mira a la cámara", ""][paso - 1]}
              </p>
            </div>

            {paso === 1 && <Camara key="documento" frontal={false} onFoto={setDocumento} />}
            {paso === 2 && <Camara key="reverso" frontal={false} onFoto={setReverso} />}
            {paso === 3 && (
              <Camara
                key="selfie"
                frontal
                onFoto={(cara) => {
                  setSelfie(cara);
                  enviar(documento!, cara);
                }}
              />
            )}

            {paso === 4 && (
              <>
                {enviando && <Revisando />}
                {error && <p className="text-sm text-red-300">{error}</p>}
                {falta && !enviando && (
                  <form
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      enviar(documento!, selfie!);
                    }}
                  >
                    {falta === "numero" ? (
                      <input
                        required
                        inputMode="numeric"
                        maxLength={10}
                        value={numero}
                        onChange={(e) => setNumero(e.target.value.replace(/\D/g, ""))}
                        placeholder="Número de cédula o DNI"
                        className={campo}
                      />
                    ) : (
                      <input
                        required
                        maxLength={80}
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Nombres y apellidos"
                        className={campo}
                      />
                    )}
                    <button type="submit" className={boton}>Continuar</button>
                  </form>
                )}
                {!enviando && (
                  <button type="button" onClick={repetir} className={falta ? "chip chip-gris w-full" : boton}>
                    Repetir las fotos
                  </button>
                )}
              </>
            )}

            {paso <= 2 && (
              <label key={paso} className="chip chip-turquesa w-full">
                <Icono nombre="documento" />
                Subir una foto que ya tengo
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => (paso === 1 ? setDocumento : setReverso)(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            )}
            {paso === 1 && (
              <button type="button" onClick={() => setPais("")} className="chip chip-gris w-full">
                Cambiar de país
              </button>
            )}
            {paso === 1 && !desdeQr && (
              <button type="button" onClick={() => setVerQr(true)} className="chip chip-violeta hidden w-full sm:flex">
                <Icono nombre="celular" />
                Hacerlo con mi celular
              </button>
            )}
            <p className="text-xs text-slate-500">
              Cuenta: {info.correo}
              {desdeQr && " (si no es tuya, cierra esta página)"} · Tus fotos se almacenarán internamente.
            </p>
          </>
        )}
        {!listo && !desdeQr && (
          <button type="button" onClick={() => window.location.assign("/")} className="chip chip-gris w-full">
            Volver
          </button>
        )}
      </div>
    </main>
  );
}
