// Trazo de la firma dibujada: curvas suaves y grosor que cambia con la velocidad,
// como un bolígrafo. Sin esto los movimientos del mouse se ven como líneas quebradas.
export type Punto = { x: number; y: number; t: number; presion?: number };

const FINO = 3.5;
const GRUESO = 9;

const medio = (a: Punto, b: Punto) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function crearTrazo(c: CanvasRenderingContext2D, inicio: Punto) {
  let anterior = inicio;
  let desde = { x: inicio.x, y: inicio.y };
  let grosor = (FINO + GRUESO) / 2;

  c.fillStyle = c.strokeStyle = "#000";
  c.lineCap = c.lineJoin = "round";
  c.beginPath(); // un toque sin moverse deja un punto
  c.arc(inicio.x, inicio.y, grosor / 2, 0, Math.PI * 2);
  c.fill();

  // Curva de "desde" a "hasta" doblando hacia "control", en pedacitos para que
  // el grosor cambie poco a poco
  function curva(control: Punto, hasta: { x: number; y: number }, nuevo: number) {
    const largo = Math.hypot(control.x - desde.x, control.y - desde.y) +
      Math.hypot(hasta.x - control.x, hasta.y - control.y);
    const pasos = Math.max(1, Math.ceil(largo / 3));
    let previo = desde;
    for (let i = 1; i <= pasos; i++) {
      const s = i / pasos;
      const r = 1 - s;
      const p = {
        x: r * r * desde.x + 2 * r * s * control.x + s * s * hasta.x,
        y: r * r * desde.y + 2 * r * s * control.y + s * s * hasta.y,
      };
      c.lineWidth = grosor + (nuevo - grosor) * s;
      c.beginPath();
      c.moveTo(previo.x, previo.y);
      c.lineTo(p.x, p.y);
      c.stroke();
      previo = p;
    }
    desde = previo;
    grosor = nuevo;
  }

  return {
    mover(real: Punto) {
      // Se acerca al punto real en vez de saltar a él: quita el temblor
      const p = {
        ...real,
        x: anterior.x + (real.x - anterior.x) * 0.65,
        y: anterior.y + (real.y - anterior.y) * 0.65,
      };
      const distancia = Math.hypot(p.x - anterior.x, p.y - anterior.y);
      if (distancia < 1.5) return;
      const velocidad = distancia / Math.max(1, p.t - anterior.t);
      // Con lápiz manda la presión; con mouse o dedo, lo rápido que se mueve
      const meta = p.presion
        ? FINO + (GRUESO - FINO) * p.presion
        : Math.max(FINO, GRUESO - velocidad * 2.5);
      curva(anterior, medio(anterior, p), grosor * 0.75 + meta * 0.25);
      anterior = p;
    },
    terminar() {
      curva(anterior, anterior, Math.max(FINO, grosor * 0.8));
    },
  };
}
