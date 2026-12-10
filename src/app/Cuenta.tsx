"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createAuth0Client, type Auth0Client } from "@auth0/auth0-spa-js";
import { API_URL, leerError, pedirConReintentos } from "./api";

const DOMINIO = process.env.NEXT_PUBLIC_AUTH0_DOMAIN ?? "";
const CLIENT_ID = process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID ?? "";

type Rol = "super_admin" | "admin" | "usuario";
type Datos = { correo: string; nombre: string; dni: string; rol: Rol };
export type SesionCuenta = {
  cabeceras: Record<string, string>;
  firmante: { nombre: string; identificacion: string };
};

const NOMBRE_ROL: Record<Rol, string> = {
  super_admin: "Super administrador",
  admin: "Administrador",
  usuario: "Usuario",
};

const estiloCampo =
  "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none";
const estiloBoton =
  "w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50";

// Un solo cliente por página: la respuesta de Auth0 solo se puede leer una vez
let cliente: Promise<{ auth0: Auth0Client; token: string | null }> | null = null;

function iniciarAuth0() {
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
  children,
}: {
  formulario: (sesion: SesionCuenta, salir: () => void) => ReactNode;
  children: ReactNode; // lo que se ve sin sesión (la entrada con clave)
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

  if (!DOMINIO || !CLIENT_ID) return children;

  const salir = () => auth0?.logout({ logoutParams: { returnTo: window.location.origin } });

  if (!token) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          disabled={!auth0}
          onClick={() => auth0?.loginWithRedirect()}
          className={estiloBoton}
        >
          Iniciar sesión
        </button>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <p className="text-center text-xs text-gray-400">o entra con tu clave</p>
        {children}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!datos && !error && <p className="text-sm text-gray-500">Abriendo tu cuenta...</p>}
      {datos && (
        <p className="text-sm text-gray-600">
          {datos.correo} · <b>{NOMBRE_ROL[datos.rol]}</b>
        </p>
      )}
      {datos && !datos.dni && <Registro token={token} onGuardado={(d) => recibir(d, token)} />}
      {datos && datos.rol !== "usuario" && (
        <Usuarios token={token} puedeCambiar={datos.rol === "super_admin"} />
      )}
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

function Usuarios({ token, puedeCambiar }: { token: string; puedeCambiar: boolean }) {
  const [lista, setLista] = useState<Datos[] | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    const res = await fetch(`${API_URL}/usuarios`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(await leerError(res));
    setLista(await res.json());
  }, [token]);

  async function cambiar(correo: string, rol: string) {
    setError("");
    try {
      const cuerpo = new FormData();
      cuerpo.append("correo", correo);
      cuerpo.append("rol", rol);
      const res = await fetch(`${API_URL}/usuarios/rol`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: cuerpo,
      });
      if (!res.ok) throw new Error(await leerError(res));
      await cargar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <details
      className="rounded-lg px-4 py-3 ring-1 ring-gray-200"
      onToggle={(e) => {
        if (e.currentTarget.open) cargar().catch((err) => setError((err as Error).message));
      }}
    >
      <summary className="cursor-pointer text-sm font-medium">Usuarios registrados</summary>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {lista?.length === 0 && <p className="mt-2 text-sm text-gray-500">Todavía no hay usuarios.</p>}
      <ul className="mt-2 divide-y divide-gray-100">
        {lista?.map((u) => (
          <li key={u.correo} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              <b>{u.nombre}</b> · {u.dni}
              <span className="block text-gray-500">{u.correo}</span>
            </span>
            {puedeCambiar && u.rol !== "super_admin" ? (
              <select
                value={u.rol}
                onChange={(e) => cambiar(u.correo, e.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-1"
              >
                <option value="usuario">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            ) : (
              <span className="text-gray-500">{NOMBRE_ROL[u.rol]}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
