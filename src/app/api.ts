// Funciones compartidas para hablar con el backend.

// Dirección del backend (se define en .env.local o en Vercel)
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export async function leerError(res: Response): Promise<string> {
  try {
    const datos = await res.json();
    if (typeof datos?.detail === "string") return datos.detail;
  } catch {
    /* respuesta sin JSON */
  }
  return `Error ${res.status}`;
}

/**
 * fetch que espera a que el servidor despierte (el plan gratis de Render se
 * "duerme"). Reintenta hasta 2 minutos si no hay respuesta o si responde
 * 502/503/504, y llama a `alTardar` cuando empieza a demorarse.
 * Devuelve la respuesta final (que puede ser un error normal, como 401).
 */
export async function pedirConReintentos(
  url: string,
  opciones: RequestInit,
  alTardar: () => void,
): Promise<Response> {
  const aviso = setTimeout(alTardar, 2000);
  const limite = Date.now() + 120_000;
  try {
    for (;;) {
      let res: Response | null = null;
      try {
        res = await fetch(url, opciones);
      } catch {
        res = null; // el servidor aún no responde
      }
      if (res && ![502, 503, 504].includes(res.status)) return res;
      if (Date.now() > limite) {
        throw new Error("La aplicación no respondió. Revisa tu internet y vuelve a intentar.");
      }
      alTardar();
      await new Promise((r) => setTimeout(r, 3000));
    }
  } finally {
    clearTimeout(aviso);
  }
}
