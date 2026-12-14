/**
 * Resultados de la evaluación docente en la escala de 0 a 10 que usan los oficios:
 * - Preguntas de escala de 1 a N: valor ÷ N × 10. Con la escala de 1 a 5 es el valor × 2, como la hoja de cálculo
 *   de las gráficas; con 1 a 4, el 4 vale 10 y el 1 vale 2.5.
 * - Preguntas Sí/No: Sí vale 10 y No vale 0 (es el porcentaje de «Sí» entre 10).
 * La calificación de una categoría es el promedio de sus preguntas en todas las respuestas del curso; la global, el
 * promedio de las categorías.
 */
import { nombreSinGrado, ordenPrograma, type Curso, type PeriodoED, type RespuestaED, type Seccion } from "./tipos";

export type Categoria = { id: string; titulo: string };
export type ResultadoCurso = {
  curso: Curso;
  respuestas: number;
  /** Calificación de 0 a 10 por categoría (null si nadie contestó esas preguntas). */
  categorias: Record<string, number | null>;
  global: number | null;
  /** Promedio de las preguntas de recomendación (0 a 10). */
  recomendacion: number | null;
  comentarios: string[];
};
export type ResultadoDocente = { docente: string; nombre: string; cursos: ResultadoCurso[]; respuestas: number; global: number | null };

export const categoriasDe = (p: PeriodoED): Categoria[] =>
  p.instrumento.secciones.filter((s) => s.categoria && s.preguntas.some((q) => q.tipo === "escala" || q.tipo === "sino")).map((s) => ({ id: s.id, titulo: s.titulo }));

const promedio = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const redondear = (x: number | null, d = 1) => (x === null ? null : Math.round(x * 10 ** d) / 10 ** d);
export const formatear = (x: number | null, d = 1) => (x === null ? "—" : (redondear(x, d) as number).toFixed(d).replace(/\.0+$/, ""));

function puntos(s: Seccion, valores: Record<string, number | string>) {
  const out: number[] = [];
  for (const q of s.preguntas) {
    const v = valores[q.id];
    if (typeof v !== "number") continue;
    if (q.tipo === "escala") out.push((v / Math.max(1, s.etiquetas.length)) * 10);
    else if (q.tipo === "sino") out.push(v ? 10 : 0);
  }
  return out;
}

export function calcularCurso(p: PeriodoED, curso: Curso, resp: RespuestaED[]): ResultadoCurso {
  const cats = categoriasDe(p);
  const propias = resp.filter((r) => r.cursoId === curso.id);
  const categorias: Record<string, number | null> = {};
  for (const c of cats) {
    const s = p.instrumento.secciones.find((x) => x.id === c.id)!;
    categorias[c.id] = promedio(propias.flatMap((r) => puntos(s, r.valores)));
  }
  const conValor = Object.values(categorias).filter((x): x is number => x !== null);
  const preguntasRec = p.instrumento.secciones.flatMap((s) => s.preguntas.filter((q) => q.tipo === "recomendacion"));
  const preguntasTexto = p.instrumento.secciones.flatMap((s) => s.preguntas.filter((q) => q.tipo === "texto"));
  return {
    curso,
    respuestas: propias.length,
    categorias,
    global: promedio(conValor),
    recomendacion: promedio(propias.flatMap((r) => preguntasRec.map((q) => r.valores[q.id]).filter((v): v is number => typeof v === "number"))),
    comentarios: propias.flatMap((r) => preguntasTexto.map((q) => r.valores[q.id]).filter((v): v is string => typeof v === "string" && v.trim().length > 0)),
  };
}

const ordenCurso = (a: Curso, b: Curso) => ordenPrograma(a.programa) - ordenPrograma(b.programa) || a.ua.localeCompare(b.ua, "es");

/** Resultados agrupados por docente (solo las unidades de aprendizaje incluidas en la encuesta). */
export function calcularPorDocente(p: PeriodoED, resp: RespuestaED[]): ResultadoDocente[] {
  const porDocente = new Map<string, ResultadoCurso[]>();
  for (const c of [...p.cursos].filter((x) => x.incluir).sort(ordenCurso)) {
    const k = c.claveDocente || c.docente;
    porDocente.set(k, [...(porDocente.get(k) ?? []), calcularCurso(p, c, resp)]);
  }
  return [...porDocente.values()]
    .map((cursos) => {
      const evaluados = cursos.filter((c) => c.respuestas > 0);
      return {
        docente: cursos[0].curso.docente,
        nombre: nombreSinGrado(cursos[0].curso.docente),
        cursos,
        respuestas: evaluados.reduce((a, c) => a + c.respuestas, 0),
        global: promedio(evaluados.map((c) => c.global).filter((x): x is number => x !== null)),
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Programas de un docente en el orden de CIDETEC, con sus cursos. */
export function porPrograma(cursos: ResultadoCurso[]) {
  const m = new Map<string, ResultadoCurso[]>();
  for (const c of cursos) m.set(c.curso.programa, [...(m.get(c.curso.programa) ?? []), c]);
  return [...m.entries()].sort((a, b) => ordenPrograma(a[0]) - ordenPrograma(b[0])).map(([programa, cs]) => ({ programa, cursos: cs }));
}
