/**
 * Reglas de la evaluación docente compartidas con el front (sigap-frontend/src/lib/evaluacion-docente/tipos.ts):
 * si cambian allá, cambian aquí.
 */
export type TipoPregunta = 'escala' | 'sino' | 'recomendacion' | 'texto' | 'opciones';
export type Pregunta = { id: string; texto: string; tipo: TipoPregunta; obligatoria: boolean; opciones?: string[] };
export type Seccion = { id: string; titulo: string; instrucciones: string; etiquetas: string[]; categoria: boolean; preguntas: Pregunta[] };
export type Instrumento = { titulo: string; descripcion: string; secciones: Seccion[] };
export type Curso = { id: string; programa: string; ua: string; clave: string; docente: string; claveDocente: string; inscritos: number; incluir: boolean };
export type PeriodoED = {
  periodo: string;
  nombre: string;
  abierta: boolean;
  instrumento: Instrumento;
  cursos: Curso[];
  firma: { nombre: string; cargo: string };
  preacta?: { archivo: string; paginas: number; excluidas: number; el: string };
};
export type ConfigED = { actual: string; periodos: Record<string, PeriodoED> };

export const PERIODO_ED = /^[AB]\d{2}$/;
const TIPOS: TipoPregunta[] = ['escala', 'sino', 'recomendacion', 'texto', 'opciones'];
const texto = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

export function validarRespuesta(ins: Instrumento, valores: Record<string, unknown>): string | null {
  const ids = new Set<string>();
  for (const s of ins.secciones)
    for (const p of s.preguntas) {
      ids.add(p.id);
      const v = valores[p.id];
      if (v === undefined || v === null || v === '') {
        if (p.obligatoria) return `Falta contestar: ${p.texto}`;
        continue;
      }
      if (p.tipo === 'texto') {
        if (typeof v !== 'string' || v.length > 2000) return `Respuesta demasiado larga: ${p.texto}`;
        continue;
      }
      const [min, max] = p.tipo === 'escala' ? [1, s.etiquetas.length] : p.tipo === 'sino' ? [0, 1] : p.tipo === 'opciones' ? [0, (p.opciones?.length ?? 1) - 1] : [0, 10];
      if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) return `Respuesta inválida: ${p.texto}`;
    }
  for (const k of Object.keys(valores)) if (!ids.has(k)) return 'La respuesta tiene preguntas que no están en el formulario';
  return null;
}

/** Revisa la configuración completa de un periodo antes de guardarla. */
export function validarPeriodo(p: PeriodoED, periodo: string): string | null {
  if (!p || typeof p !== 'object') return 'Configuración inválida';
  if (p.periodo !== periodo || !PERIODO_ED.test(periodo)) return 'Periodo inválido';
  if (typeof p.nombre !== 'string' || p.nombre.length > 60) return 'Nombre del periodo inválido';
  if (typeof p.abierta !== 'boolean') return 'Indica si la encuesta está abierta';
  if (!p.firma || !texto(p.firma.nombre, 120) || !texto(p.firma.cargo, 160)) return 'Falta quién firma los oficios';
  const ins = p.instrumento;
  if (!ins || !texto(ins.titulo, 200) || typeof ins.descripcion !== 'string' || ins.descripcion.length > 4000) return 'El formulario necesita un título';
  if (!Array.isArray(ins.secciones) || !ins.secciones.length || ins.secciones.length > 30) return 'El formulario necesita al menos una sección';
  const ids = new Set<string>();
  for (const s of ins.secciones) {
    if (!texto(s.titulo, 200) || typeof s.instrucciones !== 'string' || typeof s.categoria !== 'boolean' || !/^[\w-]{1,40}$/.test(String(s.id))) return 'Hay una sección incompleta';
    if (!Array.isArray(s.etiquetas) || !Array.isArray(s.preguntas) || !s.preguntas.length || s.preguntas.length > 60) return `La sección «${s.titulo}» no tiene preguntas`;
    if (s.preguntas.some((q) => q.tipo === 'escala') && (s.etiquetas.length < 2 || s.etiquetas.length > 10 || !s.etiquetas.every((e) => texto(e, 60))))
      return `La escala de la sección «${s.titulo}» necesita de 2 a 10 puntos, todos con su etiqueta`;
    for (const q of s.preguntas) {
      if (!texto(q.texto, 500) || !TIPOS.includes(q.tipo) || typeof q.obligatoria !== 'boolean') return `Hay una pregunta incompleta en «${s.titulo}»`;
      if (q.tipo === 'opciones' && (!Array.isArray(q.opciones) || q.opciones.length < 2 || q.opciones.length > 50 || !q.opciones.every((o) => texto(o, 200))))
        return `«${q.texto}» necesita al menos 2 opciones`;
      if (!/^[\w-]{1,40}$/.test(String(q.id)) || ids.has(q.id)) return 'Identificador de pregunta repetido o inválido';
      ids.add(q.id);
    }
  }
  if (!Array.isArray(p.cursos) || p.cursos.length > 1000) return 'Lista de unidades de aprendizaje inválida';
  const cursos = new Set<string>();
  for (const c of p.cursos) {
    if (!/^[\w.-]{1,80}$/.test(String(c.id)) || cursos.has(c.id)) return 'Unidad de aprendizaje repetida o inválida';
    cursos.add(c.id);
    if (!texto(c.programa, 200) || !texto(c.ua, 300) || !texto(c.docente, 200) || typeof c.clave !== 'string' || typeof c.claveDocente !== 'string') return `Faltan datos en una unidad de aprendizaje (${c.ua ?? c.id})`;
    if (!Number.isInteger(c.inscritos) || c.inscritos < 0 || typeof c.incluir !== 'boolean') return `Faltan datos en ${c.ua}`;
  }
  return null;
}

/** Con respuestas guardadas, las preguntas (identificador y tipo) ya no pueden cambiar: solo su redacción. */
export function cambioDePreguntas(antes: Instrumento, despues: Instrumento): string | null {
  const firma = (ins: Instrumento) =>
    ins.secciones
      .flatMap((s) => s.preguntas.map((q) => `${s.id}/${q.id}:${q.tipo}:${q.tipo === 'escala' ? s.etiquetas.length : q.tipo === 'opciones' ? (q.opciones?.length ?? 0) : ''}`))
      .sort()
      .join('|');
  return firma(antes) === firma(despues) ? null : 'Ya hay respuestas en este periodo: puedes corregir la redacción, pero no agregar ni quitar preguntas, ni cambiar su tipo, el número de puntos de la escala o de opciones';
}
