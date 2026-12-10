"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, leerError } from "../api";
import { NOMBRE_ROL, type Datos } from "../Cuenta";

const ETIQUETA = {
  super_admin: "bg-purple-100 text-purple-800",
  admin: "bg-blue-100 text-blue-800",
  usuario: "bg-gray-100 text-gray-700",
};

function iniciales(nombre: string): string {
  return nombre.split(" ").slice(0, 2).map((p) => p[0]).join("");
}

export default function ListaUsuarios({
  token,
  puedeCambiar,
}: {
  token: string;
  puedeCambiar: boolean;
}) {
  const [lista, setLista] = useState<Datos[] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    const res = await fetch(`${API_URL}/usuarios`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(await leerError(res));
    setLista(await res.json());
  }, [token]);

  useEffect(() => {
    cargar().catch((err) => setError((err as Error).message));
  }, [cargar]);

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

  const buscado = busqueda.trim().toLowerCase();
  const visibles = lista?.filter((u) =>
    `${u.nombre} ${u.dni} ${u.correo}`.toLowerCase().includes(buscado),
  );
  const totales = [
    ["Registrados", lista?.length],
    ["Administradores", lista?.filter((u) => u.rol !== "usuario").length],
    ["Usuarios", lista?.filter((u) => u.rol === "usuario").length],
  ] as const;

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-3">
        {totales.map(([titulo, total]) => (
          <div key={titulo} className="rounded-xl bg-gray-50 p-3 text-center ring-1 ring-gray-200">
            <dd className="text-2xl font-semibold">{total ?? "–"}</dd>
            <dt className="text-xs text-gray-500">{titulo}</dt>
          </div>
        ))}
      </dl>
      <input
        type="search"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="🔍 Buscar por nombre, DNI o correo"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!lista && !error && <p className="text-sm text-gray-500">Cargando...</p>}
      {visibles?.length === 0 && (
        <p className="text-sm text-gray-500">No hay usuarios que mostrar.</p>
      )}
      <ul className="divide-y divide-gray-100">
        {visibles?.map((u) => (
          <li key={u.correo} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 font-medium text-white">
              {iniciales(u.nombre)}
            </span>
            <span className="min-w-0 flex-1 break-words">
              <b>{u.nombre}</b>
              <span className="block text-gray-500">
                DNI {u.dni} · {u.correo}
              </span>
            </span>
            {puedeCambiar && u.rol !== "super_admin" ? (
              <select
                value={u.rol}
                onChange={(e) => cambiar(u.correo, e.target.value)}
                aria-label={`Rol de ${u.nombre}`}
                className="rounded-lg border border-gray-300 px-2 py-1"
              >
                <option value="usuario">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            ) : (
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${ETIQUETA[u.rol]}`}>
                {NOMBRE_ROL[u.rol]}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
