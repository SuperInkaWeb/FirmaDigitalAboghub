import { Suspense } from "react";
import Verificador from "../Verificador";

type Props = { params: Promise<{ codigo: string }> };

// Página a la que lleva el QR del sello: /verificar/<código>
export default function PaginaCodigo({ params }: Props) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-slate-400">Cargando...</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: Props) {
  const { codigo } = await params;
  return <Verificador codigo={codigo} />;
}
