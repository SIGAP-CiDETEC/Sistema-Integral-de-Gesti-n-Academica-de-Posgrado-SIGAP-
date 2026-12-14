"use client";

/**
 * Oficios de la evaluación docente (formato de la Subdirección Académica):
 * - Informe de resultados: por programa, una gráfica con las categorías de cada unidad de aprendizaje evaluada y las
 *   notas (escala, calificación global y las unidades sin evaluaciones).
 * - Oficio sin respuestas: para el docente que no tuvo ninguna evaluación en el semestre.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { categoriasDe, formatear, porPrograma, type ResultadoDocente } from "./resultados";
import type { PeriodoED } from "./tipos";

const ANCHO = 612;
const ALTO = 792;
const IZQ = 62;
const DER = ANCHO - 62;
const negro = rgb(0, 0, 0);
const gris = rgb(0.45, 0.45, 0.45);
const azulTexto = rgb(0.12, 0.23, 0.55);
const COLORES: RGB[] = [rgb(0.0, 0.6, 0.85), rgb(0.85, 0.08, 0.08), rgb(0.35, 0.8, 0.2), rgb(0.6, 0.15, 0.8), rgb(0.6, 0.15, 0.15), rgb(0.25, 0.82, 0.82), rgb(0.95, 0.6, 0.1), rgb(0.4, 0.4, 0.4)];

type Fuentes = { n: PDFFont; b: PDFFont; i: PDFFont };
type Segmento = { t: string; b?: boolean };

/** "SEMESTRE B26 (AGOSTO – DICIEMBRE 2026)" */
export const tituloSemestre = (p: PeriodoED) => `SEMESTRE ${p.periodo} (${p.nombre.toUpperCase().replace(/\s*-\s*/, " – ")})`;
const esProfesora = (docente: string) => /^(DRA|MTRA)\.?\s/i.test(docente.trim());
export const nombreArchivo = (nombre: string) =>
  nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const listaY = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
/** "el Programa de Maestría en X"; varios: "los Programas de Maestría en X y Doctorado en Y". */
const programas = (xs: string[]) => `${xs.length > 1 ? "los Programas" : "el Programa"} de ${listaY(xs)}`;

const ALTO_PLOT = 100;
/** Alto que ocupa una gráfica (para no dejar el título de una sección solo al final de la hoja). */
const altoGrafica = (grupos: number, categorias: number) => 24 + Math.ceil(grupos / 3) * (ALTO_PLOT + 48) + Math.ceil(categorias / 3) * 12 + 14;

class Documento {
  private constructor(
    readonly pdf: PDFDocument,
    readonly f: Fuentes,
    readonly ipn?: PDFImage,
    readonly cidetec?: PDFImage,
  ) {}
  p!: PDFPage;
  y = 0;
  titulo = "";

  static async crear(titulo: string) {
    const pdf = await PDFDocument.create();
    pdf.setTitle(titulo);
    pdf.setAuthor("SIGAP · CIDETEC");
    const f = { n: await pdf.embedFont(StandardFonts.Helvetica), b: await pdf.embedFont(StandardFonts.HelveticaBold), i: await pdf.embedFont(StandardFonts.HelveticaOblique) };
    const imagen = async (ruta: string) => {
      try {
        return await pdf.embedPng(await (await fetch(ruta)).arrayBuffer());
      } catch {
        return undefined;
      }
    };
    return new Documento(pdf, f, await imagen("/img/logo-ipn.png"), await imagen("/img/logo-cidetec.png"));
  }

  centrado(t: string, y: number, size: number, font: PDFFont, color = negro) {
    this.p.drawText(t, { x: ANCHO / 2 - font.widthOfTextAtSize(t, size) / 2, y, size, font, color });
  }

  pagina(semestre: string) {
    this.p = this.pdf.addPage([ANCHO, ALTO]);
    if (this.ipn) this.p.drawImage(this.ipn, { x: IZQ - 8, y: 700, width: 62, height: 62 });
    if (this.cidetec) this.p.drawImage(this.cidetec, { x: DER - 58, y: 702, width: 60, height: 58 });
    this.centrado("INSTITUTO POLITÉCNICO NACIONAL", 745, 13, this.f.n);
    this.centrado("Centro de Innovación y Desarrollo Tecnológico en Cómputo", 728, 8.5, this.f.n);
    this.centrado(semestre, 712, 7.5, this.f.b);
    this.centrado("ENCUESTA DEL DESEMPEÑO DOCENTE", 699, 7.5, this.f.b);
    this.y = 668;
  }

  /** Párrafo justificado con partes en negritas; `sangria` para las viñetas. */
  parrafo(segs: Segmento[], size = 9.5, opciones: { sangria?: number; vineta?: boolean; justificar?: boolean } = {}) {
    const x0 = IZQ + (opciones.sangria ?? 0);
    const ancho = DER - x0;
    const palabras = segs.flatMap((s) => s.t.split(/\s+/).filter(Boolean).map((w) => ({ w, font: s.b ? this.f.b : this.f.n })));
    const esp = this.f.n.widthOfTextAtSize(" ", size);
    const lineas: (typeof palabras)[] = [];
    let actual: typeof palabras = [];
    let w = 0;
    for (const p of palabras) {
      const pw = p.font.widthOfTextAtSize(p.w, size);
      if (actual.length && w + esp + pw > ancho) {
        lineas.push(actual);
        actual = [];
        w = 0;
      }
      w += (actual.length ? esp : 0) + pw;
      actual.push(p);
    }
    if (actual.length) lineas.push(actual);
    const alto = size * 1.35;
    if (opciones.vineta) this.p.drawText(">", { x: x0 - 13, y: this.y, size: size, font: this.f.b });
    lineas.forEach((l, i) => {
      const anchos = l.map((p) => p.font.widthOfTextAtSize(p.w, size));
      const usado = anchos.reduce((a, b) => a + b, 0);
      const ultima = i === lineas.length - 1;
      const hueco = opciones.justificar !== false && !ultima && l.length > 1 ? (ancho - usado) / (l.length - 1) : esp;
      let x = x0;
      l.forEach((p, k) => {
        this.p.drawText(p.w, { x, y: this.y, size, font: p.font, color: negro });
        x += anchos[k] + hueco;
      });
      this.y -= alto;
    });
  }

  firma(p: PeriodoED) {
    if (this.y < 125) this.pagina(this.titulo);
    this.y -= 16;
    this.centrado("ATENTAMENTE", this.y, 9.5, this.f.b);
    this.centrado("“La Técnica al Servicio de la Patria”", this.y - 13, 9.5, this.f.b);
    this.y -= 58;
    const ancho = Math.max(this.f.b.widthOfTextAtSize(p.firma.nombre, 9.5), 170) + 20;
    this.p.drawLine({ start: { x: ANCHO / 2 - ancho / 2, y: this.y + 12 }, end: { x: ANCHO / 2 + ancho / 2, y: this.y + 12 }, thickness: 0.7, color: negro });
    this.centrado(p.firma.nombre, this.y, 9.5, this.f.b);
    this.centrado(p.firma.cargo, this.y - 13, 9.5, this.f.b);
    this.y -= 30;
  }

  /** Corta un texto en líneas de un ancho máximo. */
  cortar(t: string, max: number, size: number, font: PDFFont) {
    const out: string[] = [];
    let l = "";
    for (const w of t.split(/\s+/)) {
      const prueba = l ? `${l} ${w}` : w;
      if (l && font.widthOfTextAtSize(prueba, size) > max) {
        out.push(l);
        l = w;
      } else l = prueba;
    }
    if (l) out.push(l);
    return out;
  }

  /** Gráfica de barras: un grupo por unidad de aprendizaje y una barra por categoría (0 a 10). */
  grafica(titulo: string, grupos: { ua: string; valores: (number | null)[] }[], categorias: string[]) {
    const POR_FILA = 3;
    const filas: (typeof grupos)[] = [];
    for (let i = 0; i < grupos.length; i += POR_FILA) filas.push(grupos.slice(i, i + POR_FILA));
    const altoPlot = ALTO_PLOT;
    const altoFila = altoPlot + 48;
    const total = altoGrafica(grupos.length, categorias.length);
    if (this.y - total < 70) this.pagina(this.titulo);
    this.centrado(titulo, this.y, 9, this.f.n);
    this.y -= 10;
    const arriba = this.y;
    const x0 = IZQ;
    const ancho = DER - IZQ;
    this.p.drawRectangle({ x: x0, y: arriba - total + 14, width: ancho, height: total - 14, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.6 });
    let y = arriba - 14;
    for (const fila of filas) {
      const base = y - altoPlot;
      const ejeX = x0 + 28;
      const anchoPlot = ancho - 40;
      for (let v = 0; v <= 10; v++) {
        const yy = base + (altoPlot * v) / 10;
        this.p.drawLine({ start: { x: ejeX, y: yy }, end: { x: ejeX + anchoPlot, y: yy }, thickness: 0.3, color: rgb(0.85, 0.85, 0.85) });
        const t = String(v);
        this.p.drawText(t, { x: ejeX - 5 - this.f.n.widthOfTextAtSize(t, 6.5), y: yy - 2, size: 6.5, font: this.f.n, color: gris });
      }
      const anchoGrupo = anchoPlot / POR_FILA;
      fila.forEach((g, gi) => {
        const n = Math.max(categorias.length, 1);
        const barra = Math.min(24, (anchoGrupo * 0.82) / n);
        const inicio = ejeX + gi * anchoGrupo + (anchoGrupo - barra * n) / 2;
        g.valores.forEach((v, k) => {
          const x = inicio + k * barra;
          const h = v === null ? 0 : (altoPlot * Math.max(0, Math.min(10, v))) / 10;
          if (h > 0) this.p.drawRectangle({ x, y: base, width: barra - 1.5, height: h, color: COLORES[k % COLORES.length] });
          const t = v === null ? "—" : formatear(v);
          const tw = this.f.b.widthOfTextAtSize(t, 6.5);
          if (h > 14) this.p.drawText(t, { x: x + (barra - 1.5) / 2 - tw / 2, y: base + h - 10, size: 6.5, font: this.f.b, color: rgb(1, 1, 1) });
          else this.p.drawText(t, { x: x + (barra - 1.5) / 2 - tw / 2, y: base + h + 2, size: 6.5, font: this.f.b, color: negro });
        });
        const lineas = this.cortar(g.ua, anchoGrupo - 8, 7, this.f.b).slice(0, 3);
        lineas.forEach((l, i) => {
          const cx = ejeX + gi * anchoGrupo + anchoGrupo / 2;
          this.p.drawText(l, { x: cx - this.f.b.widthOfTextAtSize(l, 7) / 2, y: base - 11 - i * 8.5, size: 7, font: this.f.b, color: azulTexto });
        });
      });
      y -= altoFila;
    }
    // Leyenda
    const col = ancho / 3;
    categorias.forEach((c, k) => {
      const lx = x0 + 40 + (k % 3) * col;
      const ly = y + 14 - Math.floor(k / 3) * 12;
      this.p.drawRectangle({ x: lx, y: ly, width: 6, height: 6, color: COLORES[k % COLORES.length] });
      this.p.drawText(c, { x: lx + 9, y: ly, size: 7, font: this.f.n, color: rgb(0.25, 0.25, 0.25) });
    });
    this.y = arriba - total - 4;
  }
}

/** Informe de resultados de un docente con al menos una evaluación. */
async function informe(doc: Documento, p: PeriodoED, d: ResultadoDocente) {
  const cats = categoriasDe(p);
  doc.titulo = tituloSemestre(p);
  doc.pagina(doc.titulo);
  const progs = porPrograma(d.cursos);
  const conEval = progs.filter((g) => g.cursos.some((c) => c.respuestas > 0));
  const articulo = esProfesora(d.docente) ? "a la profesora" : "al profesor";
  doc.parrafo([
    { t: `De acuerdo con las diferentes evaluaciones aplicadas ${articulo}:` },
    { t: `${d.nombre},`, b: true },
    { t: `a continuación, se presentan los resultados obtenidos en su desempeño docente en ${programas(conEval.map((g) => g.programa))}.` },
  ]);
  doc.y -= 8;
  for (const g of progs) {
    const evaluados = g.cursos.filter((c) => c.respuestas > 0);
    const sin = g.cursos.filter((c) => c.respuestas === 0);
    if (doc.y - 18 - (evaluados.length ? altoGrafica(evaluados.length, cats.length) : 16) < 70) doc.pagina(doc.titulo);
    doc.p.drawText("RESULTADOS DE LA ENCUESTA", { x: IZQ, y: doc.y, size: 9, font: doc.f.b });
    doc.y -= 18;
    if (evaluados.length)
      doc.grafica(
        g.programa,
        evaluados.map((c) => ({ ua: c.curso.ua, valores: cats.map((k) => c.categorias[k.id]) })),
        cats.map((k) => k.titulo),
      );
    else {
      doc.centrado(g.programa, doc.y, 9, doc.f.n);
      doc.y -= 16;
    }
    if (doc.y < 140) doc.pagina(doc.titulo);
    doc.p.drawText("NOTAS:", { x: IZQ, y: doc.y, size: 9, font: doc.f.n });
    doc.y -= 13;
    const nota = (segs: Segmento[]) => {
      if (doc.y < 80) doc.pagina(doc.titulo);
      doc.parrafo(segs, 9, { sangria: 22, vineta: true });
    };
    nota([{ t: "La escala de evaluación comprende desde el cero como la calificación más baja hasta el 10 como la más alta." }]);
    if (evaluados.length) {
      const global = evaluados.map((c) => c.global).filter((x): x is number => x !== null);
      const prom = global.length ? global.reduce((a, b) => a + b, 0) / global.length : null;
      nota([{ t: "En una evaluación global de 0 al 10 el desempeño académico se considera" }, { t: formatear(prom), b: true }, { t: "en la escala adoptada por la Unidad Académica." }]);
    }
    if (sin.length) {
      const varias = sin.length > 1;
      nota([
        {
          t: `En el Programa ${g.programa} ${varias ? "las unidades de aprendizaje" : "la unidad de aprendizaje"}: ${sin.map((c) => c.curso.ua).join(", ")}, ${varias ? "impartidas" : "impartida"} durante el periodo en cuestión, no ${varias ? "tuvieron" : "tuvo"} registro de evaluación por parte del alumnado.`,
        },
      ]);
    }
    doc.y -= 10;
  }
  doc.firma(p);
}

/** Oficio para el docente sin ninguna evaluación en el semestre. */
function sinRespuestas(doc: Documento, p: PeriodoED, d: ResultadoDocente) {
  doc.titulo = tituloSemestre(p);
  doc.pagina(doc.titulo);
  doc.y -= 6;
  doc.p.drawText(`${d.nombre}:`, { x: IZQ, y: doc.y, size: 10, font: doc.f.b });
  doc.y -= 24;
  const progs = porPrograma(d.cursos).map((g) => g.programa);
  doc.parrafo(
    [
      {
        t: `Derivado de la Evaluación Docente que se realiza al término de cada semestre, le informo que, en las unidades de aprendizaje impartidas en ${programas(progs)} durante el periodo en cuestión, no tuvo registro de evaluación por parte del alumnado.`,
      },
    ],
    10,
  );
  doc.y -= 10;
  doc.parrafo([{ t: "Por lo que se le sugiere que, en futuras evaluaciones, les haga la invitación a sus alumnos de llevar a cabo dicha actividad." }], 10);
  doc.y -= 30;
  doc.firma(p);
}

/** Genera el oficio que le toca a cada docente (informe o sin respuestas) en un solo PDF. */
export async function generarOficios(p: PeriodoED, docentes: ResultadoDocente[], titulo: string) {
  const doc = await Documento.crear(titulo);
  for (const d of docentes) {
    if (d.respuestas > 0) await informe(doc, p, d);
    else sinRespuestas(doc, p, d);
  }
  const bytes = await doc.pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

export function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
