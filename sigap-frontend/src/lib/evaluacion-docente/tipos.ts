/**
 * Evaluación docente: encuesta anónima que contestan los alumnos inscritos al final de cada semestre para evaluar a
 * cada profesor en cada unidad de aprendizaje que impartió. Las unidades de aprendizaje y los docentes salen del
 * preacta del semestre; Posgrado edita el instrumento y Subdirección consulta los resultados.
 *
 * Este archivo no depende del navegador ni de React: el servidor valida las respuestas con las mismas reglas.
 */

/**
 * escala: de 1 a N, con N = número de etiquetas de su sección (de 2 a 10; normalmente 5) · sino: Sí (1) / No (0) · recomendacion: 0 a 10 · texto: libre ·
 * opciones: lista desplegable (se guarda la posición de la opción elegida, desde 0).
 */
export type TipoPregunta = "escala" | "sino" | "recomendacion" | "texto" | "opciones";

export type Pregunta = { id: string; texto: string; tipo: TipoPregunta; obligatoria: boolean; opciones?: string[] };

export type Seccion = {
  id: string;
  titulo: string;
  /** Texto que se muestra antes de las preguntas (p. ej. "Tu profesor o profesora:"). */
  instrucciones: string;
  /** Etiquetas de la escala: una por punto (2 a 10), la primera vale 1 (solo para las preguntas de tipo escala). */
  etiquetas: string[];
  /** Si la sección es una categoría de los resultados (barra de la gráfica). */
  categoria: boolean;
  preguntas: Pregunta[];
};

export type Instrumento = { titulo: string; descripcion: string; secciones: Seccion[] };

/** Unidad de aprendizaje de un programa impartida por un docente (una opción de "Asignatura - Profesor"). */
export type Curso = {
  id: string;
  programa: string;
  ua: string;
  clave: string;
  /** Como aparece en el preacta, con grado (p. ej. "DR. NOMBRE APELLIDO"). */
  docente: string;
  claveDocente: string;
  /** Alumnos distintos en el preacta (para "alumnos inscritos" contra "alumnos que contestaron"). */
  inscritos: number;
  /** Posgrado puede dejar fuera alguna (p. ej. actividades complementarias); la Reinscripción semestral nunca entra. */
  incluir: boolean;
};

export type Firma = { nombre: string; cargo: string };

export type PeriodoED = {
  /** "B26" */
  periodo: string;
  /** "Agosto-Diciembre 2026" */
  nombre: string;
  abierta: boolean;
  instrumento: Instrumento;
  cursos: Curso[];
  firma: Firma;
  /** Archivo del preacta del que salieron los cursos. */
  preacta?: { archivo: string; paginas: number; excluidas: number; el: string };
};

export type ConfigED = { actual: string; periodos: Record<string, PeriodoED> };

/** Respuesta anónima: solo el curso evaluado, los valores y la fecha. */
export type RespuestaED = { id: string; periodo: string; cursoId: string; valores: Record<string, number | string>; creadoEn: string };

export const PROGRAMAS_CIDETEC: { nombre: string; siglas: string }[] = [
  { nombre: "Maestría en Tecnología de Cómputo", siglas: "MTC" },
  { nombre: "Maestría en Ciencia y Tecnología de Inteligencia Artificial y Ciencia de Datos", siglas: "MCTIAyCD" },
  { nombre: "Doctorado en Ciencia y Tecnología de Inteligencia Artificial y Ciencia de Datos", siglas: "DCTIAyCD" },
  { nombre: "Doctorado en Ingeniería de Sistemas Robóticos y Mecatrónicos", siglas: "DISRYM" },
];

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export const siglasPrograma = (p: string) => PROGRAMAS_CIDETEC.find((x) => sinAcentos(x.nombre) === sinAcentos(p))?.siglas ?? p;
export const ordenPrograma = (p: string) => {
  const i = PROGRAMAS_CIDETEC.findIndex((x) => sinAcentos(x.nombre) === sinAcentos(p));
  return i < 0 ? 99 : i;
};

/** "B26" → "Agosto-Diciembre 2026"; "A27" → "Febrero-Julio 2027". */
export const nombrePeriodo = (p: string) => {
  const m = /^([AB])-?(\d{2})$/i.exec(p.trim());
  if (!m) return "";
  return `${m[1].toUpperCase() === "A" ? "Febrero-Julio" : "Agosto-Diciembre"} 20${m[2]}`;
};

/** Identificador estable de un curso: programa + clave de la UA + clave del docente. */
export const idCurso = (programa: string, clave: string, claveDocente: string, docente: string) => {
  const base = `${sinAcentos(programa)}|${clave.trim().toUpperCase()}|${(claveDocente || sinAcentos(docente)).trim().toUpperCase()}`;
  let h = 5381;
  for (let i = 0; i < base.length; i++) h = ((h * 33) ^ base.charCodeAt(i)) >>> 0;
  return `${siglasPrograma(programa)}-${clave.trim().toUpperCase()}-${h.toString(36)}`;
};

const GRADOS = /^(DR\.?A?|DRA\.?|M\.?\s*EN\s*C\.?|MTRO\.?|MTRA\.?|ING\.?|LIC\.?|M\.?\s*C\.?)\s+/i;
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e"]);
/** "DR. ELÍAS JESÚS VENTURA MOLINA" → "Elías Jesús Ventura Molina" (para el saludo de los oficios). */
export const nombreSinGrado = (docente: string) => {
  let s = docente.trim();
  while (GRADOS.test(s)) s = s.replace(GRADOS, "");
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && MENORES.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
};

const ESCALA_FRECUENCIA = ["Nunca", "Casi nunca", "Frecuentemente", "Casi siempre", "Siempre"];
const ESCALA_CALIDAD = ["Muy mal", "Mal", "Regular", "Bien", "Muy bien"];
const TU_PROFESOR = "Tu profesor o profesora:";

const q = (id: string, texto: string, tipo: TipoPregunta = "escala", obligatoria = true): Pregunta => ({ id, texto, tipo, obligatoria });

/** Instrumento de evaluación del docente del semestre A26 (el que se usaba en Microsoft Forms). */
export const INSTRUMENTO_BASE: Instrumento = {
  titulo: "Instrumento de evaluación del docente",
  descripcion:
    "El siguiente cuestionario tiene por objetivo conocer el desempeño del docente (profesor-investigador) frente a grupo para apoyar el proceso de aprendizaje del alumno. La evaluación es de carácter anónima y confidencial de tal forma que NO repercutirá en la calificación del alumno y el profesor recibirá los resultados de la misma de manera global a fin de que su labor docente se retroalimente.\nINSTRUCCIONES: Contestar cada una de las preguntas con la mayor objetividad posible según la escala que se pretende.",
  secciones: [
    {
      id: "alumno",
      titulo: "Datos del alumno",
      instrucciones: "",
      etiquetas: [],
      categoria: false,
      preguntas: [{ id: "p6", texto: "Semestre que cursas", tipo: "opciones", obligatoria: true, opciones: ["Primero", "Segundo", "Tercero", "Cuarto", "Quinto", "Sexto", "Séptimo", "Octavo"] }],
    },
    {
      id: "puntualidad",
      titulo: "Puntualidad",
      instrucciones: TU_PROFESOR,
      etiquetas: ESCALA_FRECUENCIA,
      categoria: true,
      preguntas: [
        q("p9", "Impartió clase en los días originalmente establecidos"),
        q("p10", "Es puntual"),
        q("p11", "Cumple con el horario programado"),
        q("p12", "Cumple con el horario de atención a los alumnos"),
      ],
    },
    {
      id: "dominio",
      titulo: "Dominio de la asignatura",
      instrucciones: TU_PROFESOR,
      etiquetas: ESCALA_CALIDAD,
      categoria: true,
      preguntas: [q("p13", "Domina los contenidos"), q("p14", "Expone con claridad los temas del curso"), q("p15", "Expone temas de actualidad relacionados con el contenido del curso")],
    },
    {
      id: "habilidad",
      titulo: "Habilidad didáctica",
      instrucciones: TU_PROFESOR,
      etiquetas: ESCALA_FRECUENCIA,
      categoria: true,
      preguntas: [
        q("p16", "Utiliza variedad de estrategias de aprendizaje (exposición en clase, participación individual y en equipo, tareas, etc.)"),
        q("p17", "Se integra con los estudiantes en las actividades de aprendizaje"),
        q("p18", "Utiliza ejemplos en la exposición de los temas"),
        q("p19", "Utiliza y promueve el uso de recursos tecnológicos (plataformas, equipo, software) como apoyo al aprendizaje"),
        q("p20", "Emplea material didáctico adecuado"),
        q("p21", "Organiza los temas con una secuencia adecuada"),
        q("p22", "Resuelve dudas de los temas de la asignatura"),
        q("p23", "Estimula la participación crítica y activa de los alumnos"),
        q("p24", "Promueve la consulta de fuentes bibliográficas y/o electrónicas como apoyo al aprendizaje"),
        q("p25", "Recomienda herramientas y recursos electrónicos como apoyo al aprendizaje"),
      ],
    },
    {
      id: "programa",
      titulo: "Programa",
      instrucciones: TU_PROFESOR,
      etiquetas: [],
      categoria: true,
      preguntas: [
        q("p26", "Presentó los temas al inicio del programa", "sino"),
        q("p27", "Expone los temas de clase de acuerdo con el programa", "sino"),
        q("p28", "Cumplió con el programa", "sino"),
      ],
    },
    {
      id: "evaluacion",
      titulo: "Evaluación",
      instrucciones: TU_PROFESOR,
      etiquetas: ESCALA_FRECUENCIA,
      categoria: true,
      preguntas: [
        q("p29", "Planteó la forma de evaluación del curso al inicio del semestre"),
        q("p30", "Evalúa de acuerdo con el contenido temático visto en el curso"),
        q("p31", "Implementa evaluaciones cuyo grado de dificultad corresponde con lo visto en el curso"),
        q("p32", "Comenta oportunamente el resultado de las evaluaciones"),
      ],
    },
    {
      id: "actitud",
      titulo: "Actitud",
      instrucciones: TU_PROFESOR,
      etiquetas: ESCALA_FRECUENCIA,
      categoria: true,
      preguntas: [
        q("p33", "Es respetuoso con sus alumnos"),
        q("p34", "Considera las opiniones de los alumnos"),
        q("p35", "Fomenta el trabajo colaborativo"),
        q("p36", "Brinda apoyo y asesoría extra-clase a los alumnos"),
        q("p37", "Tiene un comportamiento ético y promueve los valores establecidos en la misión del IPN"),
        q("p38", "Establece una relación empática con los alumnos"),
      ],
    },
    {
      id: "opinion",
      titulo: "Opinión general",
      instrucciones: "",
      etiquetas: [],
      categoria: false,
      preguntas: [
        q("p39", "¿Usted recomendaría tomar un curso con el profesor?", "recomendacion"),
        q("p40", "Escriba cualquier observación que tenga del profesor o profesora", "texto", false),
      ],
    },
  ],
};

export const FIRMA_BASE: Firma = { nombre: "M. en C. Viridiana Salinas García", cargo: "Subdirectora Académica Interina CIDETEC" };

export const periodoNuevo = (periodo: string, previo?: PeriodoED): PeriodoED => ({
  periodo,
  nombre: nombrePeriodo(periodo),
  abierta: false,
  instrumento: structuredClone(previo?.instrumento ?? INSTRUMENTO_BASE),
  cursos: [],
  firma: { ...(previo?.firma ?? FIRMA_BASE) },
});

/** Revisa una respuesta contra el instrumento; devuelve el mensaje del problema o null si está bien. */
export function validarRespuesta(ins: Instrumento, valores: Record<string, unknown>): string | null {
  const ids = new Set<string>();
  for (const s of ins.secciones)
    for (const p of s.preguntas) {
      ids.add(p.id);
      const v = valores[p.id];
      const vacio = v === undefined || v === null || v === "";
      if (vacio) {
        if (p.obligatoria) return `Falta contestar: ${p.texto}`;
        continue;
      }
      if (p.tipo === "texto") {
        if (typeof v !== "string" || v.length > 2000) return `Respuesta demasiado larga: ${p.texto}`;
        continue;
      }
      const [min, max] = p.tipo === "escala" ? [1, s.etiquetas.length] : p.tipo === "sino" ? [0, 1] : p.tipo === "opciones" ? [0, (p.opciones?.length ?? 1) - 1] : [0, 10];
      if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return `Respuesta inválida: ${p.texto}`;
    }
  for (const k of Object.keys(valores)) if (!ids.has(k)) return "La respuesta tiene preguntas que no están en el formulario";
  return null;
}

/** Revisa que el instrumento esté completo (lo usa el editor y el servidor). */
export function validarInstrumento(ins: Instrumento): string | null {
  if (!ins?.titulo?.trim()) return "El formulario necesita un título";
  if (!Array.isArray(ins.secciones) || !ins.secciones.length) return "El formulario necesita al menos una sección";
  const ids = new Set<string>();
  for (const s of ins.secciones) {
    if (!s.titulo?.trim()) return "Hay una sección sin título";
    if (!Array.isArray(s.preguntas) || !s.preguntas.length) return `La sección «${s.titulo}» no tiene preguntas`;
    if (s.preguntas.some((p) => p.tipo === "escala") && (!Array.isArray(s.etiquetas) || s.etiquetas.length < 2 || s.etiquetas.length > 10 || s.etiquetas.some((e) => !e?.trim())))
      return `La escala de la sección «${s.titulo}» necesita de 2 a 10 puntos, todos con su etiqueta`;
    for (const p of s.preguntas) {
      if (!p.texto?.trim()) return `Hay una pregunta sin texto en «${s.titulo}»`;
      if (!["escala", "sino", "recomendacion", "texto", "opciones"].includes(p.tipo)) return "Tipo de pregunta desconocido";
      if (p.tipo === "opciones" && (!Array.isArray(p.opciones) || p.opciones.length < 2 || p.opciones.some((o) => !o?.trim())))
        return `«${p.texto}» necesita al menos 2 opciones (una por renglón)`;
      if (!/^[\w-]{1,40}$/.test(p.id) || ids.has(p.id)) return "Identificador de pregunta repetido o inválido";
      ids.add(p.id);
    }
  }
  return null;
}
