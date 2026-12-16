"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, leerError } from "../api";
import { NOMBRE_ROL, type Datos } from "../Cuenta";

const ETIQUETA = {
  admin: "bg-blue-500/20 text-blue-200",
  usuario: "bg-white/10 text-slate-300",
};

function iniciales(nombre: string): string {
  return nombre.split(" ").slice(0, 2).map((p) => p[0]).join("");
}

// Los documentos de otros países se guardan con el código del país delante (CL-12345678)
function otroPais(dni: string): string {
  const codigo = dni.match(/^([A-Z]{2})-/)?.[1];
  if (!codigo || codigo === "CO" || codigo === "AR") return "";
  return new Intl.DisplayNames(["es"], { type: "region" }).of(codigo) ?? codigo;
}

export default function ListaUsuarios({
  token,
  puedeCambiar,
}: {
  token: string;
  puedeCambiar: boolean;
}) {
  const [lista, setLista] = useState<(Datos & { fijo?: boolean; fotos?: boolean })[] | null>(null);
  // Fotos de la cuenta que se está revisando
  const [viendo, setViendo] = useState<{ correo: string; urls: string[] } | null>(null);
  // Foto que se abrió en grande
  const [grande, setGrande] = useState<{ url: string; titulo: string } | null>(null);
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

  useEffect(() => () => viendo?.urls.forEach((u) => URL.revokeObjectURL(u)), [viendo]);

  async function verFotos(correo: string) {
    setError("");
    if (viendo?.correo === correo) return setViendo(null);
    try {
      const urls = await Promise.all(
        ["documento", "reverso", "selfie"].map(async (tipo) => {
          const res = await fetch(`${API_URL}/usuarios/foto?tipo=${tipo}&correo=${encodeURIComponent(correo)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          // Las cuentas anteriores no tienen la parte de atrás
          if (res.status === 404 && tipo === "reverso") return "";
          if (!res.ok) throw new Error(await leerError(res));
          return URL.createObjectURL(await res.blob());
        }),
      );
      setViendo({ correo, urls: urls.filter(Boolean) });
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
    ["Administradores", lista?.filter((u) => u.rol === "admin").length],
    ["Usuarios", lista?.filter((u) => u.rol === "usuario").length],
  ] as const;

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-3">
        {totales.map(([titulo, total]) => (
          <div key={titulo} className="rounded-xl bg-white/5 p-3 text-center ring-1 ring-white/10">
            <dd className="text-2xl font-semibold">{total ?? "–"}</dd>
            <dt className="text-xs text-slate-400">{titulo}</dt>
          </div>
        ))}
      </dl>
      <input
        type="search"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Buscar por nombre, documento o correo"
        className="w-full rounded-lg border border-white/15 px-3 py-2 focus:border-blue-400 focus:outline-none"
      />
      {error && <p className="text-sm text-red-300">{error}</p>}
      {!lista && !error && <p className="text-sm text-slate-400">Cargando...</p>}
      {visibles?.length === 0 && (
        <p className="text-sm text-slate-400">No hay usuarios que mostrar.</p>
      )}
      <ul className="divide-y divide-white/10">
        {visibles?.map((u) => (
          <li key={u.correo} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-linear-to-r from-blue-600 to-indigo-600 font-medium text-white">
              {iniciales(u.nombre)}
            </span>
            <span className="min-w-0 flex-1 break-words">
              <b>{u.nombre}</b>
              <span className="block text-slate-400">
                Documento {u.dni} · {u.correo}
              </span>
              {otroPais(u.dni) && (
                <span className="mr-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">
                  Otro país: {otroPais(u.dni)} · datos escritos por la persona
                </span>
              )}
              {u.fotos && (
                <button type="button" onClick={() => verFotos(u.correo)} className="chip mt-1">
                  {viendo?.correo === u.correo ? "Ocultar fotos" : "Ver documento y selfie"}
                </button>
              )}
            </span>
            {puedeCambiar && !u.fijo ? (
              <select
                value={u.rol}
                onChange={(e) => cambiar(u.correo, e.target.value)}
                aria-label={`Rol de ${u.nombre}`}
                className="rounded-lg border border-white/15 px-2 py-1"
              >
                <option value="usuario">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            ) : (
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${ETIQUETA[u.rol]}`}>
                {NOMBRE_ROL[u.rol]}
              </span>
            )}
            {viendo?.correo === u.correo && (
              <div className="flex w-full flex-wrap gap-3 sm:pl-13">
                {viendo.urls.map((url, i) => {
                  const titulo = i === 0 ? "Por delante" : i === viendo.urls.length - 1 ? "Selfie" : "Por detrás";
                  return (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setGrande({ url, titulo })}
                      aria-label={`Ver en grande: ${titulo}`}
                      className="cursor-zoom-in text-xs text-slate-400 hover:text-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="mb-1 h-24 w-20 rounded-lg object-cover ring-1 ring-white/15 hover:ring-blue-400" />
                      {titulo}
                    </button>
                  );
                })}
              </div>
            )}
          </li>
        ))}
      </ul>
      {grande && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          aria-label={grande.titulo}
          onClose={() => setGrande(null)}
          onClick={() => setGrande(null)}
          className="m-auto cursor-zoom-out bg-transparent p-1 text-center text-white backdrop:bg-black/80"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={grande.url} alt={grande.titulo} className="max-h-[80vh] max-w-[90vw] rounded-lg" />
          <button type="button" className="chip mt-3">Cerrar</button>
        </dialog>
      )}
    </div>
  );
}
