// Convierte una foto PNG o JPG en un PDF de una hoja A4. Se hace en el navegador:
// la foto no se manda a ningún sitio.
const LADO_MAXIMO = 2400; // píxeles: suficiente para leer e imprimir
const MARGEN = 24; // puntos

export const esFoto = (archivo: File) => /\.(png|jpe?g)$/i.test(archivo.name);

export async function imagenAPdf(foto: File): Promise<File> {
  const imagen = await createImageBitmap(foto); // ya viene derecha aunque el celular la gire
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const pincel = lienzo.getContext("2d")!;
  pincel.fillStyle = "#fff"; // lo transparente queda blanco
  pincel.fillRect(0, 0, lienzo.width, lienzo.height);
  pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  const jpg = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/jpeg", 0.9));
  if (!jpg) throw new Error("No se pudo leer la foto.");

  // Hoja vertical u horizontal, según la foto, con la foto centrada
  const [ancho, alto] = lienzo.width > lienzo.height ? [842, 595] : [595, 842];
  const ajuste = Math.min((ancho - 2 * MARGEN) / lienzo.width, (alto - 2 * MARGEN) / lienzo.height);
  const w = lienzo.width * ajuste;
  const h = lienzo.height * ajuste;
  const dibujo =
    `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((ancho - w) / 2).toFixed(2)} ${((alto - h) / 2).toFixed(2)} cm /Foto Do Q`;

  const partes: BlobPart[] = [];
  const inicios: number[] = [];
  let largo = 0;
  const poner = (parte: string | Blob) => {
    partes.push(parte);
    largo += typeof parte === "string" ? parte.length : parte.size; // el texto es solo ASCII
  };
  const objeto = (...contenido: (string | Blob)[]) => {
    inicios.push(largo);
    poner(`${inicios.length} 0 obj\n`);
    contenido.forEach(poner);
    poner("\nendobj\n");
  };
  poner("%PDF-1.4\n");
  objeto("<< /Type /Catalog /Pages 2 0 R >>");
  objeto("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  objeto(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ancho} ${alto}] ` +
      "/Resources << /XObject << /Foto 4 0 R >> >> /Contents 5 0 R >>",
  );
  objeto(
    `<< /Type /XObject /Subtype /Image /Width ${lienzo.width} /Height ${lienzo.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.size} >>\nstream\n`,
    jpg,
    "\nendstream",
  );
  objeto(`<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`);
  const tabla = largo;
  poner(
    `xref\n0 ${inicios.length + 1}\n0000000000 65535 f \n` +
      inicios.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("") +
      `trailer\n<< /Size ${inicios.length + 1} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`,
  );
  return new File(partes, foto.name.replace(/\.[^.]+$/, "") + ".pdf", { type: "application/pdf" });
}
