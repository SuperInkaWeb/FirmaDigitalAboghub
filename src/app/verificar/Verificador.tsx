"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, leerError, pedirConReintentos } from "../api";
import Icono from "../Icono";

const MAX_PDF_MB = 10;

type Registro = {
  codigo: string;
  firmante: string;
  identificacion: string;
  tipo: "simple" | "certificado";
  documento: string;
  lugar: string;
  razon: string;
  fecha: string;
};

type FirmaRevisada = {
  firmante: string;
  fecha: string | null;
  estado: "valido" | "cambios" | "modificado";
  detalle: string;
  registro: Registro | null;
};

function formatoFecha(iso: string | null): string {
  if (!iso) return "fecha desconocida";
  return new Date(iso).toLocaleString("es-EC", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Guayaquil",
  });
}

function tipoTexto(tipo: Registro["tipo"]): string {
  return tipo === "simple"
    ? "Firma electrónica simple (no acreditada)"
    : "Firma con certificado digital";
}

const colores = {
  verde: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30",
  amarillo: "bg-amber-500/10 text-amber-200 ring-amber-400/30",
  rojo: "bg-red-500/10 text-red-300 ring-red-400/30",
  gris: "bg-white/5 text-slate-300 ring-white/10",
};

function Caja({ color, children }: { color: keyof typeof colores; children: React.ReactNode }) {
  return <div className={`rounded-lg px-4 py-3 text-sm ring-1 ${colores[color]}`}>{children}</div>;
}

function Espera({ lento, texto }: { lento: boolean; texto: string }) {
  return (
    <Caja color="gris">
      <span className="inline-flex items-center gap-2">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-transparent" />
        {lento ? "Abriendo la aplicación... la primera vez puede tardar hasta un minuto." : texto}
      </span>
    </Caja>
  );
}

export default function Verificador({ codigo }: { codigo: string | null }) {
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [estadoRegistro, setEstadoRegistro] = useState<"cargando" | "ok" | "no_existe" | "error">(
    "cargando",
  );
  const [lentoRegistro, setLentoRegistro] = useState(false);

  const [revisando, setRevisando] = useState(false);
  const [lentoPdf, setLentoPdf] = useState(false);
  const [firmas, setFirmas] = useState<FirmaRevisada[] | null>(null);
  const [errorPdf, setErrorPdf] = useState("");
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [arrastrando, setArrastrando] = useState(false);

  // Si se llegó desde un QR, buscar la firma registrada con ese código
  useEffect(() => {
    if (!codigo) return;
    let vigente = true;
    pedirConReintentos(`${API_URL}/registro/${encodeURIComponent(codigo)}`, {}, () => {
      if (vigente) setLentoRegistro(true);
    })
      .then(async (res) => {
        if (!vigente) return;
        if (res.status === 404) return setEstadoRegistro("no_existe");
        if (!res.ok) return setEstadoRegistro("error");
        setRegistro(await res.json());
        setEstadoRegistro("ok");
      })
      .catch(() => vigente && setEstadoRegistro("error"));
    return () => {
      vigente = false;
    };
  }, [codigo]);

  async function revisarPdf(archivo: File | undefined) {
    setFirmas(null);
    setErrorPdf("");
    if (!archivo) return;
    setNombreArchivo(archivo.name);
    if (!archivo.name.toLowerCase().endsWith(".pdf")) return setErrorPdf("Elige un archivo .pdf");
    if (archivo.size > MAX_PDF_MB * 1024 * 1024) {
      return setErrorPdf(`El PDF supera ${MAX_PDF_MB} MB.`);
    }
    const datos = new FormData();
    datos.append("pdf", archivo);
    setRevisando(true);
    setLentoPdf(false);
    try {
      const res = await pedirConReintentos(
        `${API_URL}/verificar-pdf`,
        { method: "POST", body: datos },
        () => setLentoPdf(true),
      );
      if (!res.ok) throw new Error(await leerError(res));
      setFirmas((await res.json()).firmas);
    } catch (err) {
      setErrorPdf((err as Error).message);
    } finally {
      setRevisando(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center  p-4">
      <div className="w-full max-w-xl space-y-6 rounded-2xl bg-slate-900/70 backdrop-blur-xl p-8 shadow-2xl shadow-black/40 ring-1 ring-white/10">
        <header className="flex flex-col items-center text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-to-r from-blue-600 to-indigo-600 text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8" aria-hidden="true">
              <path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </span>
          <h1 className="text-2xl font-semibold">Verificar documento</h1>
          <p className="text-sm text-slate-400">Comprueba quién firmó un PDF y si fue modificado después</p>
        </header>

        {codigo && (
          <section className="space-y-2">
            <h2 className="font-medium">1. Firma del código QR</h2>
            {estadoRegistro === "cargando" && (
              <Espera lento={lentoRegistro} texto="Buscando la firma..." />
            )}
            {estadoRegistro === "no_existe" && (
              <Caja color="rojo">
                ❌ <b>No existe ninguna firma con este código.</b> El QR podría ser falso o estar mal
                copiado.
              </Caja>
            )}
            {estadoRegistro === "error" && (
              <Caja color="amarillo">
                No se pudo consultar el registro en este momento. Intenta de nuevo en un rato.
              </Caja>
            )}
            {estadoRegistro === "ok" && registro && (
              <Caja color="verde">
                <p className="mb-2">
                  ✅ <b>Esta firma existe en el registro de Firma App.</b> Estos son los datos del
                  documento original:
                </p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  <dt className="font-medium">Firmado por:</dt>
                  <dd>{registro.firmante}</dd>
                  {registro.identificacion && (
                    <>
                      <dt className="font-medium">Identificación:</dt>
                      <dd>{registro.identificacion}</dd>
                    </>
                  )}
                  <dt className="font-medium">Fecha:</dt>
                  <dd>{formatoFecha(registro.fecha)}</dd>
                  {registro.lugar && (
                    <>
                      <dt className="font-medium">Lugar:</dt>
                      <dd>{registro.lugar}</dd>
                    </>
                  )}
                  {registro.razon && (
                    <>
                      <dt className="font-medium">Motivo:</dt>
                      <dd>{registro.razon}</dd>
                    </>
                  )}
                  <dt className="font-medium">Documento:</dt>
                  <dd className="break-all">{registro.documento}</dd>
                  <dt className="font-medium">Tipo:</dt>
                  <dd>{tipoTexto(registro.tipo)}</dd>
                </dl>
              </Caja>
            )}
            {estadoRegistro === "ok" && (
              <Caja color="amarillo">
                ⚠️ <b>Escanear el QR no comprueba que tu archivo no haya sido editado</b>: el QR
                sigue igual aunque alguien cambie el PDF. Para saberlo, <b>sube el PDF aquí abajo</b>.
                Si tienes el documento impreso, compara que el nombre, la fecha y el contenido
                coincidan con estos datos.
              </Caja>
            )}
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-medium">
            {codigo ? "2. ¿El PDF que tienes es el original?" : "Sube el PDF que quieres comprobar"}
          </h2>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              revisarPdf(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center focus-within:ring-2 focus-within:ring-blue-500 hover:border-blue-400 hover:bg-blue-500/10 ${
              arrastrando ? "border-blue-400 bg-blue-500/10" : "border-white/15"
            }`}
          >
            <Icono nombre="documento" className="h-9 w-9 text-blue-300" />
            <span className="text-sm text-slate-300">Arrastra tu PDF aquí o</span>
            <span className="rounded-lg bg-linear-to-r from-blue-600 to-indigo-600 px-4 py-2 font-medium text-white">
              Seleccionar archivo
            </span>
            <span className="max-w-full break-all text-xs text-slate-400">
              {nombreArchivo || `Máximo ${MAX_PDF_MB} MB. El archivo solo se revisa, no se guarda.`}
            </span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                revisarPdf(e.target.files?.[0]);
                e.target.value = ""; // permite volver a revisar el mismo archivo
              }}
              className="sr-only"
            />
          </label>
          {revisando && <Espera lento={lentoPdf} texto="Revisando el documento..." />}
          {errorPdf && <Caja color="rojo">{errorPdf}</Caja>}
          {firmas && <Resultado firmas={firmas} codigo={codigo} />}
        </section>

        <p className="text-xs leading-relaxed text-slate-400">
          Las firmas simples de Firma App no son firmas acreditadas. Las firmas hechas con un
          certificado digital de Ecuador también se pueden comprobar en FirmaEC.
        </p>
        <Link
          href="/"
          className="block rounded-lg border border-white/15 px-4 py-2.5 text-center text-sm font-medium text-slate-300 hover:bg-white/10"
        >
          ← Volver al inicio
        </Link>
      </div>
    </main>
  );
}

function Resultado({ firmas, codigo }: { firmas: FirmaRevisada[]; codigo: string | null }) {
  if (firmas.length === 0) {
    return (
      <Caja color="rojo">
        ❌ <b>Este PDF no tiene ninguna firma digital.</b> Si se ve un sello o un QR, es solo un
        dibujo: la firma se borró (por ejemplo, al editarlo con otro programa) o nunca tuvo una.
      </Caja>
    );
  }
  const coincideCodigo = !codigo || firmas.some((f) => f.registro?.codigo === codigo);

  return (
    <div className="space-y-2">
      {!coincideCodigo && (
        <Caja color="rojo">
          ❌ <b>Este PDF no es el documento del código QR.</b> Ninguna de sus firmas corresponde a
          ese código: puede ser otro documento o una copia alterada.
        </Caja>
      )}
      {firmas.map((f, i) => {
        if (f.estado === "modificado") {
          return (
            <Caja key={i} color="rojo">
              ❌ <b>Firma de {f.firmante || "desconocido"}: documento alterado.</b> {f.detalle}
            </Caja>
          );
        }
        if (f.estado === "cambios") {
          return (
            <Caja key={i} color="amarillo">
              ⚠️ <b>Firma de {f.firmante}: el documento fue editado después de firmar.</b> La firma
              es de la versión anterior; lo que se ve ahora incluye cambios posteriores.
            </Caja>
          );
        }
        if (f.registro) {
          return (
            <Caja key={i} color="verde">
              ✅ <b>Documento auténtico.</b> Firmado en Firma App por <b>{f.registro.firmante}</b>{" "}
              el {formatoFecha(f.registro.fecha)} ({tipoTexto(f.registro.tipo).toLowerCase()}).{" "}
              {f.detalle}
            </Caja>
          );
        }
        return (
          <Caja key={i} color="amarillo">
            ⚠️ <b>Firma de {f.firmante}</b> ({formatoFecha(f.fecha)}): no fue modificada, pero{" "}
            <b>no está registrada en Firma App</b>. Si se hizo con un certificado digital (por
            ejemplo, desde FirmaEC), compruébala en FirmaEC. Si dice ser una firma de Firma App,
            podría ser falsa.
          </Caja>
        );
      })}
    </div>
  );
}
