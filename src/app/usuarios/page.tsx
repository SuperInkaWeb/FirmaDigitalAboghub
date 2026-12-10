"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, leerError, pedirConReintentos } from "../api";
import { iniciarAuth0, type Datos } from "../Cuenta";
import ListaUsuarios from "./ListaUsuarios";

export default function PaginaUsuarios() {
  const [sesion, setSesion] = useState<{ token: string; rol: Datos["rol"] } | null>(null);
  const [aviso, setAviso] = useState("Abriendo...");

  useEffect(() => {
    iniciarAuth0()
      .then(async ({ token }) => {
        if (!token) return setAviso("Inicia sesión para ver esta página.");
        const res = await pedirConReintentos(
          `${API_URL}/yo`,
          { headers: { Authorization: `Bearer ${token}` } },
          () => setAviso("Abriendo la aplicación..."),
        );
        if (!res.ok) throw new Error(await leerError(res));
        const { rol } = (await res.json()) as Datos;
        if (rol === "usuario") return setAviso("Solo un administrador puede ver esta página.");
        setSesion({ token, rol });
      })
      .catch((e) => setAviso((e as Error).message));
  }, []);

  return (
    <main className="flex flex-1 items-start justify-center bg-gradient-to-b from-blue-50 to-gray-100 p-4">
      <div className="w-full max-w-3xl space-y-6 rounded-2xl bg-white p-8 shadow-lg ring-1 ring-gray-200">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">👥 Usuarios registrados</h1>
            <p className="text-sm text-gray-500">
              {sesion?.rol === "super_admin"
                ? "Elige quién es administrador."
                : "Personas registradas en Firma App."}
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            ← Volver
          </Link>
        </header>
        {sesion ? (
          <ListaUsuarios token={sesion.token} puedeCambiar={sesion.rol === "super_admin"} />
        ) : (
          <p className="text-sm text-gray-600">{aviso}</p>
        )}
      </div>
    </main>
  );
}
