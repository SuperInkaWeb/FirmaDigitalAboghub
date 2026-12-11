"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { createAuth0Client, type Auth0Client } from "@auth0/auth0-spa-js";
import { API_URL, leerError, pedirConReintentos } from "./api";

const DOMINIO = process.env.NEXT_PUBLIC_AUTH0_DOMAIN ?? "";
const CLIENT_ID = process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID ?? "";

type Rol = "super_admin" | "admin" | "usuario";
export type Datos = { correo: string; nombre: string; dni: string; rol: Rol };
export type SesionCuenta = {
  cabeceras: Record<string, string>;
  firmante: { nombre: string; identificacion: string };
};

export const NOMBRE_ROL: Record<Rol, string> = {
  super_admin: "Super administrador",
  admin: "Administrador",
  usuario: "Usuario",
};

const estiloCampo =
  "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
const estiloBoton =
  "w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50";

const estiloSecundario =
  "rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100";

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

  const recibir = useCallback((nuevos: Datos, idToken: string) => {
    setDatos(nuevos);
    if (nuevos.dni) {
      setSesion({
        cabeceras: { Authorization: `Bearer ${idToken}` },
        firmante: { nombre: nuevos.nombre, identificacion: nuevos.dni },
      });
    }
  }, []);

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
    return <p className="text-sm text-red-700">El inicio de sesión no está configurado.</p>;
  }

  const salir = () => auth0?.logout({ logoutParams: { returnTo: window.location.origin } });

  if (!token) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          disabled={!auth0}
          onClick={() => auth0?.loginWithRedirect()}
          className={`${estiloBoton} py-3 text-lg shadow-sm`}
        >
          🔐 Iniciar sesión
        </button>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <p className="border-t border-gray-200 pt-4 text-center text-xs text-gray-500">
          ¿Solo quieres comprobar si un documento es auténtico?
        </p>
        <Link href="/verificar" className={`${estiloSecundario} block px-4 py-2.5 text-center`}>
          🔍 Verificar un documento
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!datos && !error && <p className="text-sm text-gray-500">Abriendo tu cuenta...</p>}
      {datos && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-600">
            {datos.correo} · <b>{NOMBRE_ROL[datos.rol]}</b>
          </p>
          <Link href="/verificar" className={`${estiloSecundario} px-3 py-1.5`}>
            🔍 Verificar un documento
          </Link>
        </div>
      )}
      {datos && datos.rol !== "usuario" && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-purple-50 px-4 py-3 ring-1 ring-purple-200">
          <div>
            <h2 className="font-semibold text-purple-900">
              Panel de {NOMBRE_ROL[datos.rol].toLowerCase()}
            </h2>
            <p className="text-xs text-purple-800">
              {datos.rol === "super_admin"
                ? "Mira quién está registrado y elige los administradores."
                : "Mira quién está registrado."}
            </p>
          </div>
          <Link
            href="/usuarios"
            className="rounded-lg bg-purple-700 px-4 py-2 text-sm font-medium text-white hover:bg-purple-800"
          >
            👥 Ver usuarios →
          </Link>
        </section>
      )}
      {datos && !datos.dni && <Registro token={token} onGuardado={(d) => recibir(d, token)} />}
      {datos?.dni && <VerificarDni token={token} />}
      {sesion ? (
        formulario(sesion, salir)
      ) : (
        <button type="button" onClick={salir} className="text-xs text-gray-500 underline">
          Salir
        </button>
      )}
    </div>
  );
}

const MENSAJES_DNI: Record<string, string> = {
  sin_iniciar: "Verifica que el DNI registrado sea tuyo, con tu documento y una selfie. Se abre una página nueva.",
  pendiente: "Tienes una verificación en proceso. Cuando termines en la otra página, pulsa «Revisar resultado».",
  en_revision: "Tu verificación está en revisión. Vuelve a pulsar «Revisar resultado» más tarde.",
  verificado: "✅ Tu DNI está verificado.",
  no_coincide: "El documento no coincide con el DNI que registraste.",
  rechazado: "La verificación no se completó.",
};

function VerificarDni({ token }: { token: string }) {
  const [estado, setEstado] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const revisar = useCallback(async () => {
    setError("");
    setCargando(true);
    try {
      const res = await fetch(`${API_URL}/verificar-dni/estado`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await leerError(res));
      setEstado((await res.json()).estado);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    revisar();
  }, [revisar]);

  async function iniciar() {
    setError("");
    setCargando(true);
    try {
      const res = await fetch(`${API_URL}/verificar-dni/iniciar`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await leerError(res));
      const { url } = await res.json();
      window.open(url, "_blank", "noopener");
      setEstado("pendiente");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }

  if (estado === null) return null;

  const accion =
    estado === "verificado" ? null : estado === "sin_iniciar" || estado === "no_coincide" || estado === "rechazado" ? (
      <button type="button" disabled={cargando} onClick={iniciar} className={estiloBoton}>
        {estado === "sin_iniciar" ? "🪪 Verificar mi DNI" : "🔁 Intentar de nuevo"}
      </button>
    ) : (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={cargando}
          onClick={revisar}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
          {cargando ? "Revisando..." : "Revisar resultado"}
        </button>
        <button
          type="button"
          disabled={cargando}
          onClick={iniciar}
          className="rounded-lg px-4 py-2 text-sm font-medium text-gray-500 underline hover:text-gray-700 disabled:opacity-50"
        >
          Empezar de nuevo
        </button>
      </div>
    );

  return (
    <section className="space-y-3 rounded-xl bg-white px-4 py-3 ring-1 ring-gray-200">
      <h2 className="font-semibold">Verificación de identidad</h2>
      <p className="text-sm text-gray-700">{MENSAJES_DNI[estado] ?? ""}</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {accion}
    </section>
  );
}

function Registro({ token, onGuardado }: { token: string; onGuardado: (d: Datos) => void }) {
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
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
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={guardando} className={estiloBoton}>
        {guardando ? "Guardando..." : "Guardar mis datos"}
      </button>
    </form>
  );
}
