"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { createAuth0Client, type Auth0Client } from "@auth0/auth0-spa-js";
import { API_URL, leerError, pedirConReintentos } from "./api";
import Icono from "./Icono";

const DOMINIO = process.env.NEXT_PUBLIC_AUTH0_DOMAIN ?? "";
const CLIENT_ID = process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID ?? "";

type Rol = "admin" | "usuario";
export type Datos = { correo: string; nombre: string; dni: string; rol: Rol; puede_firmar?: boolean };
export type SesionCuenta = {
  cabeceras: Record<string, string>;
  firmante: { nombre: string; identificacion: string };
};

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: "Administrador",
  usuario: "Usuario",
};

const estiloCampo =
  "mt-1 w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none";
const estiloBoton =
  "w-full rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-50";

const estiloSecundario =
  "rounded-lg border border-white/15 text-sm font-medium text-slate-300 hover:bg-white/10";

// Un solo cliente por página: la respuesta de Auth0 solo se puede leer una vez
let cliente: Promise<{ auth0: Auth0Client; token: string | null }> | null = null;

export function iniciarAuth0() {
  cliente ??= (async () => {
    const auth0 = await createAuth0Client({
      domain: DOMINIO,
      clientId: CLIENT_ID,
      authorizationParams: { redirect_uri: window.location.origin },
    });
    const url = new URLSearchParams(window.location.search);
    if (url.has("state") && (url.has("code") || url.has("error"))) {
      try {
        await auth0.handleRedirectCallback();
      } finally {
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
    const token = (await auth0.getIdTokenClaims())?.__raw ?? null;
    return { auth0, token };
  })();
  return cliente;
}

export default function Cuenta({
  formulario,
}: {
  formulario: (sesion: SesionCuenta, salir: () => void) => ReactNode;
}) {
  const [auth0, setAuth0] = useState<Auth0Client | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [sesion, setSesion] = useState<SesionCuenta | null>(null);
  const [error, setError] = useState("");
  const [creando, setCreando] = useState(false);

  const recibir = useCallback((nuevos: Datos, idToken: string) => {
    setDatos(nuevos);
    // Sin verificar no hay formulario de firma (el servidor también lo exige)
    if (nuevos.dni && nuevos.puede_firmar !== false) {
      setSesion({
        cabeceras: { Authorization: `Bearer ${idToken}` },
        firmante: { nombre: nuevos.nombre, identificacion: nuevos.dni },
      });
    }
  }, []);

  // Al verificarse la identidad se vuelve a pedir la cuenta, para abrir la firma
  const recargar = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${API_URL}/yo`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) recibir(await res.json(), token);
  }, [token, recibir]);

  useEffect(() => {
    if (!DOMINIO || !CLIENT_ID) return;
    iniciarAuth0()
      .then(async ({ auth0, token }) => {
        setAuth0(auth0);
        if (!token) return;
        setToken(token);
        const res = await pedirConReintentos(
          `${API_URL}/yo`,
          { headers: { Authorization: `Bearer ${token}` } },
          () => {},
        );
        if (!res.ok) throw new Error(await leerError(res));
        recibir(await res.json(), token);
      })
      .catch((e) => setError((e as Error).message));
  }, [recibir]);

  if (!DOMINIO || !CLIENT_ID) {
    return <p className="text-sm text-red-300">El inicio de sesión no está configurado.</p>;
  }

  const salir = () => auth0?.logout({ logoutParams: { returnTo: window.location.origin } });

  // Mientras Auth0 revisa si ya hay sesión (p. ej. al volver de Didit) no se muestra
  // el inicio: así la pantalla no salta de un lado a otro.
  if (!token && !auth0 && !error) return <Esqueleto />;

  if (!token) {
    return (
      <div className="aparecer space-y-4">
        <button
          type="button"
          disabled={!auth0}
          onClick={() => auth0?.loginWithRedirect({ authorizationParams: { ui_locales: "es" } })}
          className={`${estiloBoton} py-3 text-lg shadow-sm`}
        >
          <Icono nombre="candado" />Iniciar sesión
        </button>
        <button
          type="button"
          disabled={!auth0}
          aria-expanded={creando}
          onClick={() => setCreando(!creando)}
          className="w-full rounded-lg border border-blue-400/60 px-4 py-2.5 font-medium text-blue-300 hover:bg-blue-500/10 disabled:opacity-50"
        >
          <Icono nombre="pluma" />Crear cuenta
        </button>
        {creando && (
          <div className="rounded-xl bg-blue-500/10 p-3">
            <p className="mb-2 text-center text-sm text-slate-300">¿Qué tipo de cuenta quieres?</p>
            <div className="grid grid-cols-2 gap-3">
            {(["usuario", "admin"] as const).map((rol) => (
              <button
                key={rol}
                type="button"
                disabled={!auth0}
                onClick={() => {
                  // Se recuerda para dejarlo elegido al llenar los datos
                  localStorage.setItem("tipoCuenta", rol);
                  auth0?.loginWithRedirect({ authorizationParams: { screen_hint: "signup", ui_locales: "es" } });
                }}
                className="rounded-lg border border-blue-400/60 bg-white/5 px-3 py-2.5 font-medium text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
              >
                <Icono nombre={rol === "usuario" ? "persona" : "escudo"} />
                {NOMBRE_ROL[rol]}
              </button>
            ))}
            </div>
          </div>
        )}
        {error && <p className="text-sm text-red-300">{error}</p>}
        <p className="border-t border-white/10 pt-4 text-center text-xs text-slate-400">
          ¿Solo quieres comprobar si un documento es auténtico?
        </p>
        <Link href="/verificar" className={`${estiloSecundario} block px-4 py-2.5 text-center`}>
          <Icono nombre="buscar" />Verificar un documento
        </Link>
      </div>
    );
  }

  return (
    <div className="aparecer space-y-4">
      {error && <p className="text-sm text-red-300">{error}</p>}
      {!datos && !error && <Esqueleto />}
      {datos && (
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-sm text-slate-300">{datos.correo}</p>
          <span className="rounded-full bg-blue-500/20 px-3 py-0.5 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/30">
            {NOMBRE_ROL[datos.rol]}
          </span>
        </div>
      )}
      {datos?.rol === "admin" && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-purple-500/10 px-4 py-3 ring-1 ring-purple-400/30">
          <div>
            <h2 className="font-semibold text-purple-200">
              Panel de {NOMBRE_ROL[datos.rol].toLowerCase()}
            </h2>
            <p className="text-xs text-purple-300">
              Mira quién está registrado y cambia sus roles.
            </p>
          </div>
          <Link
            href="/usuarios"
            className="rounded-lg bg-linear-to-r from-violet-700 to-purple-700 px-4 py-2 text-sm font-medium text-white hover:brightness-110"
          >
            <Icono nombre="personas" />Ver usuarios →
          </Link>
        </section>
      )}
      {datos && !datos.dni && (
        <SinDatos token={token} onGuardado={(d) => recibir(d, token)} onVerificado={recargar} />
      )}
      {datos?.dni && <VerificarDni token={token} onVerificado={recargar} />}
      {datos?.dni && datos.rol === "usuario" && <HacerseAdmin token={token} onListo={setDatos} />}
      {sesion ? (
        formulario(sesion, salir)
      ) : (
        <>
          {datos?.dni && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-400/30">
              Para firmar documentos, primero verifica tu identidad.
            </p>
          )}
        </>
      )}
      <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
        <Link
          href="/verificar"
          className="rounded-lg border border-blue-400/40 bg-blue-500/10 px-4 py-2.5 text-center text-sm font-medium text-blue-200 hover:bg-blue-500/20"
        >
          <Icono nombre="buscar" />Verificar un documento
        </Link>
        <button
          type="button"
          onClick={salir}
          className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-200 hover:bg-red-500/20"
        >
          <Icono nombre="salir" />Salir
        </button>
      </div>
    </div>
  );
}

const MENSAJES_DNI: Record<string, string> = {
  verificado: "✅ Tu identidad está verificada.",
  no_coincide: "El documento no coincide con el número que registraste.",
  duplicado: "Ese documento ya está registrado en otra cuenta.",
  sin_datos: "No pudimos leer tu nombre y número de documento. Intenta de nuevo con una foto más clara.",
  no_encontrado: "No se encontró ese número de documento.",
  no_disponible: "La comprobación todavía no está disponible para tu documento.",
  pendiente: "Estamos esperando el resultado de tu verificación. Se actualiza sola; si tarda, pulsa «Revisar resultado».",
  en_revision: "Tu verificación está en revisión. Vuelve a pulsar «Revisar resultado» más tarde.",
  rechazado: "La verificación no se completó.",
};

const BOTON_SUAVE =
  "rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 disabled:opacity-50";

// Cuenta sin datos: con verificación de identidad el nombre y el documento salen
// del propio documento; solo sin ella se escriben a mano.
function SinDatos({ token, onGuardado, onVerificado }: {
  token: string; onGuardado: (d: Datos) => void; onVerificado: () => void;
}) {
  const [modo, setModo] = useState<string | null>(null);
  useEffect(() => {
    fetch(`${API_URL}/verificar-dni/estado`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => setModo(d?.modo ?? "consulta"))
      .catch(() => setModo("consulta"));
  }, [token]);
  if (!modo) return null;
  if (modo === "consulta") return <Registro token={token} onGuardado={onGuardado} />;
  return <VerificarDni token={token} onVerificado={onVerificado} completar />;
}

function Esqueleto() {
  return (
    <div className="animate-pulse space-y-3" aria-label="Cargando">
      <div className="mx-auto h-4 w-48 rounded bg-white/10" />
      <div className="mx-auto h-5 w-24 rounded-full bg-white/10" />
      <div className="h-24 rounded-xl bg-white/5" />
    </div>
  );
}

function VerificarDni({ token, onVerificado, completar = false }: {
  token: string; onVerificado: () => void; completar?: boolean;
}) {
  const [info, setInfo] = useState<{ estado: string; modo: string } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const cabecera = { Authorization: `Bearer ${token}` };

  // En silencio: se repite solo mientras se espera, sin parpadeos ni errores en pantalla
  const revisar = useCallback(async (silencio = false) => {
    if (!silencio) {
      setError("");
      setCargando(true);
    }
    try {
      const res = await fetch(`${API_URL}/verificar-dni/estado`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await leerError(res));
      setInfo(await res.json());
    } catch (err) {
      if (!silencio) setError((err as Error).message);
    } finally {
      if (!silencio) setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    // Al volver de Didit, la dirección trae datos de la sesión: se limpian
    const url = new URL(window.location.href);
    if (url.searchParams.has("verificationSessionId")) {
      window.history.replaceState({}, "", url.pathname);
    }
    revisar();
  }, [revisar]);

  const previo = useRef<string | null>(null);
  useEffect(() => {
    const ahora = info?.estado ?? null;
    if ((completar || previo.current) && previo.current !== "verificado" && ahora === "verificado") onVerificado();
    previo.current = ahora;
  }, [info?.estado, onVerificado, completar]);

  const esperando = info?.modo === "selfie" && (info.estado === "pendiente" || info.estado === "en_revision");
  useEffect(() => {
    if (!esperando) return;
    let vueltas = 0;
    const cada = setInterval(() => {
      // Hasta 5 minutos; después queda el botón «Revisar resultado»
      if (++vueltas > 75) clearInterval(cada);
      else revisar(true);
    }, 4000);
    const alVolver = () => revisar(true);
    window.addEventListener("focus", alVolver);
    return () => {
      clearInterval(cada);
      window.removeEventListener("focus", alVolver);
    };
  }, [esperando, revisar]);

  async function pedir(ruta: string) {
    setError("");
    setCargando(true);
    try {
      const res = await fetch(`${API_URL}${ruta}`, { method: "POST", headers: cabecera });
      if (!res.ok) throw new Error(await leerError(res));
      return await res.json();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }

  async function comprobar() {
    const datos = await pedir("/verificar-dni");
    if (datos) setInfo({ modo: "consulta", estado: datos.estado });
  }

  async function empezar() {
    const datos = await pedir("/verificar-dni/iniciar");
    if (!datos) return;
    window.location.assign(datos.url);
  }

  if (!info) return <div className="h-24 animate-pulse rounded-xl bg-white/5" />;
  const { estado, modo } = info;
  const listo = estado === "verificado";

  // Verificación propia: un solo botón que lleva a la página de las fotos
  async function irAFotos() {
    const datos = await pedir("/verificar-identidad/enlace");
    if (!datos) return;
    if (!datos.codigo) return setError("El servidor se está actualizando. Espera unos minutos y vuelve a intentarlo.");
    window.location.assign(`/verificacion#${datos.codigo}`);
  }

  if (modo === "propia" && !listo) {
    return (
      <section className="aparecer space-y-3 rounded-xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
        <h2 className="font-semibold">Verificación de identidad</h2>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <button type="button" disabled={cargando} onClick={irAFotos} className={estiloBoton}>
          <Icono nombre="identidad" />
          Verificar mi identidad
        </button>
      </section>
    );
  }

  const selfie = modo === "selfie";
  const enCurso = estado === "pendiente" || estado === "en_revision";

  let intro = MENSAJES_DNI[estado] ?? "";
  if (estado === "sin_iniciar") {
    intro = selfie
      ? "Verificaremos tu documento y una selfie. Tu nombre y cédula se toman de él."
      : "Comprueba que tu documento exista y esté a tu nombre. El número se envía a un servicio externo de consulta.";
  }

  return (
    <section
      className={`aparecer space-y-3 rounded-xl px-4 py-3 ring-1 transition-colors ${
        listo ? "bg-emerald-500/10 ring-emerald-400/25" : "bg-white/5 ring-white/10"
      }`}
    >
      <h2 className={`font-semibold ${listo ? "text-emerald-100" : ""}`}>{selfie ? "Verificación de identidad" : "Comprobación del documento"}</h2>
      <p className={`text-sm ${listo ? "text-emerald-200/90" : "text-slate-300"}`}>{intro}</p>
      {!selfie && estado === "verificado" && (
        <p className="text-xs text-slate-400">Esto no comprueba que seas su titular.</p>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {estado === "sin_iniciar" || estado === "no_encontrado" || (selfie && ["rechazado", "no_coincide", "sin_datos"].includes(estado)) ? (
        <button type="button" disabled={cargando} onClick={selfie ? empezar : comprobar} className={estiloBoton}>
          <Icono nombre={selfie && estado !== "sin_iniciar" ? "repetir" : "identidad"} />
          {selfie ? (estado === "sin_iniciar" ? "Verificar mi identidad" : "Intentar de nuevo") : cargando ? "Comprobando..." : "Comprobar mi documento"}
        </button>
      ) : null}
      {selfie && enCurso && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={cargando} onClick={() => revisar()} className={BOTON_SUAVE}>
            {cargando ? "Revisando..." : "Revisar resultado"}
          </button>
          <button type="button" disabled={cargando} onClick={empezar} className="px-4 py-2 text-sm text-slate-400 underline hover:text-white disabled:opacity-50">
            Empezar de nuevo
          </button>
        </div>
      )}
    </section>
  );
}

function HacerseAdmin({ token, onListo }: { token: string; onListo: (d: Datos) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const cuerpo = new FormData();
      cuerpo.append("codigo", codigo);
      const res = await fetch(`${API_URL}/yo/admin`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: cuerpo,
      });
      if (!res.ok) throw new Error(await leerError(res));
      onListo(await res.json());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-xs text-blue-300 underline">
        <Icono nombre="escudo" />Soy administrador: tengo un código
      </button>
    );
  }
  return (
    <form onSubmit={enviar} className="space-y-2">
      <CampoCodigo valor={codigo} onCambio={setCodigo} />
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button type="submit" className={estiloBoton}>
        Activar administrador
      </button>
    </form>
  );
}

function CampoCodigo({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">Código de administrador</span>
      <input
        type="password"
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        autoComplete="off"
        required
        className={estiloCampo}
      />
    </label>
  );
}

function Registro({ token, onGuardado }: { token: string; onGuardado: (d: Datos) => void }) {
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
  const [tipo, setTipo] = useState(() => localStorage.getItem("tipoCuenta") ?? "usuario");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const cuerpo = new FormData();
      cuerpo.append("nombre", nombre);
      cuerpo.append("dni", dni);
      if (tipo === "admin") cuerpo.append("codigo", codigo);
      const res = await fetch(`${API_URL}/yo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: cuerpo,
      });
      if (!res.ok) throw new Error(await leerError(res));
      onGuardado(await res.json());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-3">
      <p className="text-sm">
        Registra tus datos para poder firmar. Revísalos bien: <b>después no se pueden cambiar</b>.
      </p>
      <label className="block">
        <span className="text-sm font-medium">Nombres y apellidos</span>
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={80}
          required
          className={estiloCampo}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">DNI o cédula</span>
        <input
          value={dni}
          onChange={(e) => setDni(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          maxLength={10}
          required
          className={estiloCampo}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Tipo de cuenta</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={estiloCampo}>
          <option value="usuario">Usuario</option>
          <option value="admin">Administrador</option>
        </select>
      </label>
      {tipo === "admin" && <CampoCodigo valor={codigo} onCambio={setCodigo} />}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={guardando} className={estiloBoton}>
        {guardando ? "Guardando..." : "Guardar mis datos"}
      </button>
    </form>
  );
}
