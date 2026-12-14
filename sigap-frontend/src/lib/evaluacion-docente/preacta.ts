/**
 * Lectura del preacta grupal (PDF de la Dirección de Posgrado): de cada página saca el programa, la unidad de
 * aprendizaje con su clave, el docente con su clave, el periodo y los registros de los alumnos. Una página sin
 * encabezado es la continuación de la anterior. La "Reinscripción semestral" no es una unidad de aprendizaje.
 *
 * Solo se guardan los cursos y cuántos alumnos tiene cada uno; los nombres y registros de los alumnos no salen
 * del navegador.
 */
import { idCurso, type Curso } from "./tipos";

export type Texto = { x: number; y: number; s: string };

export type Acta = { pagina: number; programa: string; ua: string; clave: string; docente: string; claveDocente: string; periodo: string; nombrePeriodo: string; registros: string[] };

export type LecturaPreacta = { paginas: number; actas: Acta[]; cursos: Curso[]; excluidas: Acta[]; sinLeer: number[]; periodo: string; nombrePeriodo: string };

const REGISTRO = /^[AB]\d{6}$/;
const cerca = (a: number, b: number, tol = 3) => Math.abs(a - b) <= tol;
const unir = (xs: Texto[]) =>
  xs
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((t) => t.s.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

export const esReinscripcion = (ua: string, clave: string) => /reinscrip/i.test(ua) || /^RSem/i.test(clave);

/** Lee una página; devuelve null si no tiene encabezado (es continuación) y solo los registros. */
export function leerPagina(textos: Texto[], pagina: number): { acta: Acta | null; registros: string[] } {
  const et = (re: RegExp) => textos.find((t) => re.test(t.s.trim()) && t.x < 80);
  const lUA = et(/^UNIDAD DE APRENDIZAJE:?$/i);
  const lDoc = et(/^DOCENTE:?$/i);
  const lProg = et(/^PROGRAMA ACAD[EÉ]MICO:?$/i);
  const lPer = et(/^PERIODO:?$/i);
  const lReg = textos.find((t) => /^REGISTRO$/i.test(t.s.trim()));
  const total = textos.find((t) => /TOTAL DE REGISTROS/i.test(t.s));
  const firmas = textos.find((t) => /^EL DOCENTE$/i.test(t.s.trim()));
  const techo = lReg?.y ?? Infinity;
  const piso = Math.max(total?.y ?? -Infinity, firmas?.y ?? -Infinity, 60);
  const registros = textos.filter((t) => REGISTRO.test(t.s.trim()) && t.x < 80 && t.y < techo && t.y > piso).map((t) => t.s.trim());
  if (!lUA || !lDoc || !lProg) return { acta: null, registros };

  const programa = unir(textos.filter((t) => t !== lProg && cerca(t.y, lProg.y) && t.x > lProg.x + 40));
  const bloqueUA = textos.filter((t) => t.y < lUA.y - 3 && t.y > lDoc.y + 3);
  const claveT = bloqueUA.filter((t) => t.x > 440 && /^[0-9A-Za-z]{4,12}$/.test(t.s.trim()));
  const ua = unir(bloqueUA.filter((t) => !claveT.includes(t) && t.x < 440));
  const clave = claveT.map((t) => t.s.trim())[0] ?? "";
  const filaDoc = textos.filter((t) => t !== lDoc && cerca(t.y, lDoc.y) && t.x > lDoc.x + 40);
  const docente = unir(filaDoc.filter((t) => t.x < 440));
  const claveDocente = unir(filaDoc.filter((t) => t.x >= 440));
  const filaPer = lPer ? textos.filter((t) => t !== lPer && cerca(t.y, lPer.y) && t.x > lPer.x + 20).sort((a, b) => a.x - b.x) : [];
  const periodo = filaPer[0]?.s.trim() ?? "";
  const nombrePeriodo = unir(filaPer.slice(1));
  return { acta: { pagina, programa, ua, clave, docente, claveDocente, periodo, nombrePeriodo, registros }, registros };
}

/** Junta las páginas en actas y las actas en cursos (programa + UA + docente). */
export function armarLectura(paginas: Texto[][]): LecturaPreacta {
  const actas: Acta[] = [];
  const sinLeer: number[] = [];
  paginas.forEach((textos, i) => {
    const { acta, registros } = leerPagina(textos, i + 1);
    if (acta) actas.push(acta);
    else if (actas.length) actas[actas.length - 1].registros.push(...registros);
    else sinLeer.push(i + 1);
  });
  const excluidas = actas.filter((a) => esReinscripcion(a.ua, a.clave));
  const porCurso = new Map<string, Curso & { regs: Set<string> }>();
  for (const a of actas) {
    if (excluidas.includes(a) || !a.ua || !a.docente) {
      if (!excluidas.includes(a)) sinLeer.push(a.pagina);
      continue;
    }
    const id = idCurso(a.programa, a.clave, a.claveDocente, a.docente);
    const c = porCurso.get(id) ?? { id, programa: a.programa, ua: a.ua, clave: a.clave, docente: a.docente, claveDocente: a.claveDocente, inscritos: 0, incluir: true, regs: new Set<string>() };
    a.registros.forEach((r) => c.regs.add(r));
    porCurso.set(id, c);
  }
  const cursos = [...porCurso.values()].map(({ regs, ...c }) => ({ ...c, inscritos: regs.size }));
  const periodo = actas.find((a) => a.periodo)?.periodo ?? "";
  const nombrePeriodo = actas.find((a) => a.nombrePeriodo)?.nombrePeriodo ?? "";
  return { paginas: paginas.length, actas, cursos, excluidas, sinLeer, periodo, nombrePeriodo };
}

/** Extrae los textos con su posición de cada página del PDF (en el navegador, con pdf.js). */
export async function textosDelPdf(datos: ArrayBuffer): Promise<Texto[][]> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(datos) }).promise;
  const paginas: Texto[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n);
    const tc = await p.getTextContent();
    paginas.push(
      tc.items.flatMap((it) => ("str" in it && it.str.trim() ? [{ x: it.transform[4] as number, y: it.transform[5] as number, s: it.str }] : [])),
    );
    p.cleanup();
  }
  await doc.destroy();
  return paginas;
}

export async function leerPreacta(archivo: File): Promise<LecturaPreacta> {
  const buf = await archivo.arrayBuffer();
  if (new TextDecoder().decode(buf.slice(0, 5)) !== "%PDF-") throw new Error("El archivo no es un PDF");
  return armarLectura(await textosDelPdf(buf));
}
