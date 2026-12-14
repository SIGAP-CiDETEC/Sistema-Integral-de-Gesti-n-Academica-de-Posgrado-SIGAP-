"use client";

import { API_URL, MODO_API, api } from "../api";
import { validarInstrumento, validarRespuesta, type ConfigED, type Curso, type Instrumento, type PeriodoED, type RespuestaED } from "./tipos";

export type ConfigServidor = ConfigED & { respuestas: Record<string, number> };
export type EncuestaPublica =
  | { abierta: false; periodo: string; nombre: string }
  | { abierta: true; periodo: string; nombre: string; instrumento: Instrumento; cursos: Pick<Curso, "id" | "programa" | "ua" | "docente">[] };

/*
 * Demostración (sin servidor): la configuración y las respuestas se guardan en este navegador, con las mismas reglas
 * que aplica el servidor. Sirve para probar el flujo completo en Vercel.
 */
const CLAVE_CONFIG = "sigap-evaluacion-docente-demo";
const CLAVE_RESP = "sigap-evaluacion-docente-demo-respuestas";
const leer = <T,>(k: string, def: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? def;
  } catch {
    return def;
  }
};
const escribir = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const configLocal = () => leer<ConfigED>(CLAVE_CONFIG, { actual: "", periodos: {} });
const respLocal = () => leer<RespuestaED[]>(CLAVE_RESP, []);
const conCuentas = (c: ConfigED): ConfigServidor => {
  const respuestas: Record<string, number> = {};
  for (const r of respLocal()) respuestas[r.periodo] = (respuestas[r.periodo] ?? 0) + 1;
  return { ...c, respuestas };
};
const firmaPreguntas = (ins: Instrumento) =>
  ins.secciones
    .flatMap((s) => s.preguntas.map((q) => `${s.id}/${q.id}:${q.tipo}:${q.tipo === "escala" ? s.etiquetas.length : q.tipo === "opciones" ? (q.opciones?.length ?? 0) : ""}`))
    .sort()
    .join("|");

function guardarLocal(p: PeriodoED, actual: boolean): ConfigServidor {
  const e = validarInstrumento(p.instrumento);
  if (e) throw new Error(e);
  const c = configLocal();
  const previo = c.periodos[p.periodo];
  const resp = respLocal().filter((r) => r.periodo === p.periodo);
  if (previo && resp.length) {
    if (firmaPreguntas(previo.instrumento) !== firmaPreguntas(p.instrumento))
      throw new Error("Ya hay respuestas en este periodo: puedes corregir la redacción, pero no agregar ni quitar preguntas, ni cambiar su tipo, el número de puntos de la escala o de opciones");
    if (resp.some((r) => !p.cursos.some((x) => x.id === r.cursoId))) throw new Error("No se puede quitar una unidad de aprendizaje que ya tiene respuestas");
  }
  const nuevo: ConfigED = { actual: actual || !c.actual ? p.periodo : c.actual, periodos: { ...c.periodos, [p.periodo]: p } };
  for (const [k, x] of Object.entries(nuevo.periodos)) if (k !== nuevo.actual && x.abierta) nuevo.periodos[k] = { ...x, abierta: false };
  escribir(CLAVE_CONFIG, nuevo);
  return conCuentas(nuevo);
}

export const leerConfig = async () => (MODO_API ? api<ConfigServidor>("/evaluacion-docente") : conCuentas(configLocal()));
export const guardarPeriodo = async (p: PeriodoED, actual = false) =>
  MODO_API ? api<ConfigServidor>(`/evaluacion-docente/${p.periodo}`, { metodo: "PUT", cuerpo: { valor: p, actual } }) : guardarLocal(p, actual);
export const leerRespuestas = async (periodo: string) => (MODO_API ? api<RespuestaED[]>(`/evaluacion-docente/${periodo}/respuestas`) : respLocal().filter((r) => r.periodo === periodo));
export const borrarRespuesta = async (periodo: string, id: string) => {
  if (MODO_API) return api<{ ok: true }>(`/evaluacion-docente/${periodo}/respuestas/${id}`, { metodo: "DELETE" });
  escribir(CLAVE_RESP, respLocal().filter((r) => r.id !== id));
  return { ok: true as const };
};

/** El formulario público no usa la sesión (lo contesta cualquiera con el enlace). */
async function publica<T>(cuerpo?: unknown): Promise<T> {
  const r = await fetch(`${API_URL}/evaluacion-docente/publica`, {
    method: cuerpo ? "POST" : "GET",
    headers: cuerpo ? { "content-type": "application/json" } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => null);
  if (!r.ok) {
    const m = (datos as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(m) ? m.join(". ") : m || "No se pudo completar la operación");
  }
  return datos as T;
}

export async function leerEncuesta(): Promise<EncuestaPublica> {
  if (MODO_API) return publica<EncuestaPublica>();
  const c = configLocal();
  const p = c.periodos[c.actual];
  if (!p?.abierta) return { abierta: false, periodo: p?.periodo ?? "", nombre: p?.nombre ?? "" };
  return { abierta: true, periodo: p.periodo, nombre: p.nombre, instrumento: p.instrumento, cursos: p.cursos.filter((x) => x.incluir).map(({ id, programa, ua, docente }) => ({ id, programa, ua, docente })) };
}

const guardarRespuestaLocal = (periodo: string, cursoId: string, valores: Record<string, number | string>) =>
  escribir(CLAVE_RESP, [...respLocal(), { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, periodo, cursoId, valores, creadoEn: new Date().toISOString() }]);

export async function enviarRespuesta(cursoId: string, valores: Record<string, number | string>) {
  if (MODO_API) return publica<{ ok: true }>({ cursoId, valores });
  const c = configLocal();
  const p = c.periodos[c.actual];
  if (!p?.abierta) throw new Error("La evaluación docente está cerrada");
  if (!p.cursos.some((x) => x.id === cursoId && x.incluir)) throw new Error("Elige la asignatura y el profesor");
  const e = validarRespuesta(p.instrumento, valores);
  if (e) throw new Error(e);
  guardarRespuestaLocal(p.periodo, cursoId, valores);
  return { ok: true as const };
}

/**
 * Solo en la demostración: llena respuestas al azar en unas dos terceras partes de las unidades de aprendizaje para
 * ver resultados y oficios sin contestar la encuesta muchas veces. Algunos docentes quedan sin respuestas a propósito.
 */
export function generarRespuestasPrueba(periodo: string) {
  if (MODO_API) throw new Error("Solo en la demostración");
  const p = configLocal().periodos[periodo];
  if (!p) throw new Error("Primero carga el preacta");
  const docentes = [...new Set(p.cursos.map((c) => c.claveDocente || c.docente))];
  const azar = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
  let n = 0;
  for (const c of p.cursos.filter((x) => x.incluir)) {
    const d = docentes.indexOf(c.claveDocente || c.docente);
    if (d % 4 === 3 || Math.random() < 0.2) continue;
    const base = azar(3, 5);
    for (let i = 0, k = Math.max(1, Math.min(c.inscritos, azar(1, 4))); i < k; i++) {
      const valores: Record<string, number | string> = {};
      for (const s of p.instrumento.secciones)
        for (const q of s.preguntas) {
          if (q.tipo === "escala") valores[q.id] = Math.max(1, Math.min(s.etiquetas.length, Math.round((base * s.etiquetas.length) / 5) + azar(-1, 0)));
          else if (q.tipo === "sino") valores[q.id] = Math.random() < 0.85 ? 1 : 0;
          else if (q.tipo === "recomendacion") valores[q.id] = Math.max(0, Math.min(10, base * 2 + azar(-2, 0)));
          else if (Math.random() < 0.3) valores[q.id] = "Respuesta de prueba generada por la demostración.";
        }
      guardarRespuestaLocal(periodo, c.id, valores);
      n++;
    }
  }
  return n;
}

/** Enlace que Posgrado comparte con los alumnos. */
export const enlaceEncuesta = () => (typeof window === "undefined" ? "/evaluacion-docente" : `${window.location.origin}/evaluacion-docente`);
