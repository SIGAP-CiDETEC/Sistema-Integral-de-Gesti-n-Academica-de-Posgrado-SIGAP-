"use client";

import { useState } from "react";
import { AlignLeft, ArrowDown, ArrowUp, CheckSquare, ChevronDown, CopyPlus, Eye, Gauge, ListOrdered, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Aviso, botonSecundario, inputBase } from "@/components/posgrado/ui";
import { INSTRUMENTO_BASE, type Instrumento, type PeriodoED, type Pregunta, type Seccion, type TipoPregunta } from "@/lib/evaluacion-docente/tipos";
import { PreguntaForm, SeccionForm } from "./EncuestaPublica";

const nuevoId = (pre: string) => `${pre}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const TIPOS: { id: TipoPregunta; t: string; ayuda: string; icono: typeof Gauge }[] = [
  { id: "escala", t: "Escala", ayuda: "Usa la escala de la sección (p. ej. de 1 a 5: Nunca… Siempre)", icono: ListOrdered },
  { id: "sino", t: "Sí / No", ayuda: "Sí cuenta 10 y No cuenta 0 en los resultados", icono: CheckSquare },
  { id: "recomendacion", t: "Calificación de 0 a 10", ayuda: "Como «¿Recomendaría al profesor?»", icono: Gauge },
  { id: "opciones", t: "Lista de opciones", ayuda: "El alumno elige una opción de una lista", icono: ChevronDown },
  { id: "texto", t: "Texto libre", ayuda: "Respuesta escrita (observaciones)", icono: AlignLeft },
];
const tipoDe = (t: TipoPregunta) => TIPOS.find((x) => x.id === t)!;

/** Escalas listas para elegir según el número de puntos. */
const ESCALAS_POR_PUNTOS: Record<number, { t: string; etiquetas: string[] }[]> = {
  3: [
    { t: "Frecuencia", etiquetas: ["Nunca", "A veces", "Siempre"] },
    { t: "Calidad", etiquetas: ["Mal", "Regular", "Bien"] },
    { t: "Acuerdo", etiquetas: ["En desacuerdo", "Neutral", "De acuerdo"] },
  ],
  4: [
    { t: "Frecuencia", etiquetas: ["Nunca", "Casi nunca", "Casi siempre", "Siempre"] },
    { t: "Calidad", etiquetas: ["Mal", "Regular", "Bien", "Muy bien"] },
    { t: "Acuerdo", etiquetas: ["Totalmente en desacuerdo", "En desacuerdo", "De acuerdo", "Totalmente de acuerdo"] },
  ],
  5: [
    { t: "Frecuencia", etiquetas: ["Nunca", "Casi nunca", "Frecuentemente", "Casi siempre", "Siempre"] },
    { t: "Calidad", etiquetas: ["Muy mal", "Mal", "Regular", "Bien", "Muy bien"] },
    { t: "Acuerdo", etiquetas: ["Totalmente en desacuerdo", "En desacuerdo", "Neutral", "De acuerdo", "Totalmente de acuerdo"] },
  ],
};
const numerica = (n: number) => Array.from({ length: n }, (_, k) => String(k + 1));
const escalasDe = (n: number) => [...(ESCALAS_POR_PUNTOS[n] ?? []), { t: "Solo números", etiquetas: numerica(n) }];
const FRECUENCIA_5 = ESCALAS_POR_PUNTOS[5][0].etiquetas;
/** Al cambiar el número de puntos conserva el tipo de escala (Frecuencia, Calidad…) si existe en el nuevo tamaño. */
function cambiarPuntos(etiquetas: string[], n: number) {
  const actual = escalasDe(etiquetas.length).find((e) => e.etiquetas.join("|") === etiquetas.join("|"))?.t;
  return [...(escalasDe(n).find((e) => e.t === actual)?.etiquetas ?? ESCALAS_POR_PUNTOS[n]?.[0]?.etiquetas ?? numerica(n))];
}


const mover = <T,>(xs: T[], i: number, d: number) => {
  const n = [...xs];
  const [x] = n.splice(i, 1);
  n.splice(Math.max(0, Math.min(n.length, i + d)), 0, x);
  return n;
};

const campo = "w-full rounded-none border-0 border-b border-transparent bg-transparent px-0 py-1 outline-none transition hover:border-gray-300 focus:border-b-2 focus:border-primary";
const iconoBtn = "rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:pointer-events-none disabled:opacity-30";

/**
 * Editor del cuestionario al estilo de Microsoft Forms: el formulario se ve como lo verá el alumno; al hacer clic en una
 * pregunta se edita en su lugar (texto, tipo, opciones, obligatoria) y abajo de cada sección se agregan preguntas
 * eligiendo su tipo. Las secciones con «categoría» son las barras de la gráfica de resultados.
 */
export function EditorFormulario({ p, respuestas, onChange }: { p: PeriodoED; respuestas: number; onChange: (p: PeriodoED) => void }) {
  const fijo = respuestas > 0;
  const ins = p.instrumento;
  const [activa, setActiva] = useState<string | null>(null);
  const [vista, setVista] = useState(false);
  const [agregando, setAgregando] = useState<string | null>(null);

  const ponerIns = (c: Partial<Instrumento>) => onChange({ ...p, instrumento: { ...ins, ...c } });
  const ponerSeccion = (i: number, c: Partial<Seccion>) => ponerIns({ secciones: ins.secciones.map((s, k) => (k === i ? { ...s, ...c } : s)) });
  const ponerPregunta = (i: number, j: number, c: Partial<Pregunta>) => ponerSeccion(i, { preguntas: ins.secciones[i].preguntas.map((q, k) => (k === j ? { ...q, ...c } : q)) });

  const agregarPregunta = (i: number, tipo: TipoPregunta, despues?: number) => {
    const q: Pregunta = { id: nuevoId("q"), texto: "", tipo, obligatoria: tipo !== "texto", ...(tipo === "opciones" ? { opciones: ["Opción 1", "Opción 2"] } : {}) };
    const s = ins.secciones[i];
    const pos = despues === undefined ? s.preguntas.length : despues + 1;
    const preguntas = [...s.preguntas.slice(0, pos), q, ...s.preguntas.slice(pos)];
    const cambio: Partial<Seccion> = { preguntas };
    if (tipo === "escala" && s.etiquetas.length < 2) cambio.etiquetas = [...FRECUENCIA_5];
    ponerSeccion(i, cambio);
    setActiva(q.id);
    setAgregando(null);
  };

  let numero = 0;

  if (vista)
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-sm text-navy-800">
          Vista previa: así lo ve el alumno (aquí no se guarda nada).
          <button type="button" onClick={() => setVista(false)} className={botonSecundario}>
            <Pencil size={15} /> Volver a editar
          </button>
        </div>
        <VistaPrevia ins={ins} />
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600">Haz clic en cualquier pregunta para editarla. Los cambios se guardan con el botón «Guardar».</p>
        <div className="flex gap-2">
          {!fijo && (
            <button
              type="button"
              onClick={() => window.confirm("¿Reemplazar todo el formulario por el instrumento del semestre A26?") && ponerIns(structuredClone(INSTRUMENTO_BASE))}
              className={botonSecundario}
            >
              <RotateCcw size={15} /> Instrumento A26
            </button>
          )}
          <button type="button" onClick={() => setVista(true)} className={botonSecundario}>
            <Eye size={15} /> Vista previa
          </button>
        </div>
      </div>

      {fijo && (
        <Aviso tono="info" titulo={`Ya hay ${respuestas} respuestas en este semestre`}>
          Puedes corregir la redacción de títulos, preguntas y etiquetas, pero no agregar, quitar, mover ni cambiar el tipo de las preguntas (cambiaría lo que significan las respuestas ya
          guardadas).
        </Aviso>
      )}

      {/* Encabezado */}
      <section className="rounded-xl border border-gray-200 border-t-8 border-t-guinda bg-white p-6 shadow-sm">
        <input value={ins.titulo} onChange={(e) => ponerIns({ titulo: e.target.value })} placeholder="Título del formulario" className={`${campo} text-2xl text-gray-900`} aria-label="Título del formulario" />
        <textarea
          value={ins.descripcion}
          onChange={(e) => ponerIns({ descripcion: e.target.value })}
          placeholder="Descripción e instrucciones"
          rows={Math.min(10, Math.max(3, Math.ceil(ins.descripcion.length / 95) + ins.descripcion.split("\n").length))}
          className={`${campo} mt-3 resize-y text-sm leading-relaxed text-gray-600`}
          aria-label="Descripción"
        />
        <p className="mt-3 text-xs text-gray-400">El alumno elige primero su programa, el profesor y la asignatura (salen del preacta); después vienen estas secciones.</p>
      </section>

      {ins.secciones.map((s, i) => {
        const conEscala = s.preguntas.some((q) => q.tipo === "escala");
        return (
          <div key={s.id} className="space-y-3">
            {/* Encabezado de la sección */}
            <section className="rounded-xl border border-gray-200 border-l-4 border-l-primary bg-white p-5 shadow-sm">
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <p className="text-xs font-medium text-gray-400">
                    Sección {i + 1} de {ins.secciones.length}
                  </p>
                  <input value={s.titulo} onChange={(e) => ponerSeccion(i, { titulo: e.target.value })} placeholder="Título de la sección" className={`${campo} text-lg font-semibold text-gray-900`} aria-label="Título de la sección" />
                  <input
                    value={s.instrucciones}
                    onChange={(e) => ponerSeccion(i, { instrucciones: e.target.value })}
                    placeholder="Texto antes de las preguntas (opcional), p. ej. «Tu profesor o profesora:»"
                    className={`${campo} mt-1 text-sm text-gray-600`}
                    aria-label="Texto antes de las preguntas"
                  />
                </div>
                <div className="flex shrink-0 items-center">
                  <button type="button" className={iconoBtn} disabled={fijo || i === 0} onClick={() => ponerIns({ secciones: mover(ins.secciones, i, -1) })} title="Subir sección">
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" className={iconoBtn} disabled={fijo || i === ins.secciones.length - 1} onClick={() => ponerIns({ secciones: mover(ins.secciones, i, 1) })} title="Bajar sección">
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className={iconoBtn}
                    disabled={fijo || ins.secciones.length < 2}
                    onClick={() => window.confirm(`¿Eliminar la sección «${s.titulo}» y sus ${s.preguntas.length} preguntas?`) && ponerIns({ secciones: ins.secciones.filter((_, k) => k !== i) })}
                    title="Eliminar sección"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-gray-100 pt-3">
                <Interruptor
                  activo={s.categoria}
                  deshabilitado={fijo}
                  onChange={(v) => ponerSeccion(i, { categoria: v })}
                  texto="Categoría de los resultados"
                  ayuda="Aparece como barra en la gráfica y cuenta para la evaluación global"
                />
              </div>

              {conEscala && (
                <div className="mt-3 rounded-lg bg-gray-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
                      Escala de las preguntas: de 1 a
                      <select
                        value={s.etiquetas.length}
                        disabled={fijo}
                        onChange={(e) => ponerSeccion(i, { etiquetas: cambiarPuntos(s.etiquetas, Number(e.target.value)) })}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm disabled:bg-gray-100"
                        aria-label="Número de puntos de la escala"
                      >
                        {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {escalasDe(s.etiquetas.length).map((e) => (
                        <button
                          key={e.t}
                          type="button"
                          onClick={() => ponerSeccion(i, { etiquetas: [...e.etiquetas] })}
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${s.etiquetas.join("|") === e.etiquetas.join("|") ? "border-primary bg-primary text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100"}`}
                        >
                          {e.t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={`mt-2 grid gap-2 ${s.etiquetas.length <= 5 ? "sm:grid-cols-5" : "sm:grid-cols-4 lg:grid-cols-5"}`}>
                    {s.etiquetas.map((et, k) => (
                      <label key={k} className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 py-1">
                        <span className="text-xs font-semibold text-gray-400">{k + 1}</span>
                        <input
                          value={et}
                          onChange={(e) => ponerSeccion(i, { etiquetas: s.etiquetas.map((x, m) => (m === k ? e.target.value : x)) })}
                          className="w-full bg-transparent text-sm outline-none"
                          aria-label={`Etiqueta del ${k + 1}`}
                        />
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    En los resultados se convierte a 0–10 en proporción: el {s.etiquetas.length} vale 10 y el 1 vale {(10 / s.etiquetas.length).toFixed(1).replace(/\.0$/, "")}.
                    {s.etiquetas.length === 5 && " (Es el valor × 2, como en el Excel de las gráficas.)"} Usa la misma escala de un semestre a otro para poder comparar.
                  </p>
                </div>
              )}
            </section>

            {/* Preguntas */}
            {s.preguntas.map((q, j) => {
              numero++;
              const n = numero;
              const T = tipoDe(q.tipo);
              if (activa !== q.id)
                return (
                  <section
                    key={q.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiva(q.id)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setActiva(q.id))}
                    className="group cursor-pointer rounded-xl border border-gray-200 bg-white px-5 py-1 shadow-sm transition hover:border-primary/40 hover:shadow"
                  >
                    <div className="pointer-events-none">
                      <PreguntaForm q={{ ...q, texto: `${n}. ${q.texto || "Pregunta sin texto"}` }} etiquetas={s.etiquetas} valor={undefined} poner={() => undefined} />
                    </div>
                    <p className="-mt-2 mb-2 flex items-center gap-1 text-xs text-gray-400 opacity-0 transition group-hover:opacity-100">
                      <Pencil size={12} /> Clic para editar · {T.t}
                    </p>
                  </section>
                );
              return (
                <section key={q.id} className="rounded-xl border border-gray-200 border-l-4 border-l-primary bg-white p-5 shadow-md">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="pt-2 text-sm font-medium text-gray-500">{n}.</span>
                    <textarea
                      autoFocus
                      value={q.texto}
                      onChange={(e) => ponerPregunta(i, j, { texto: e.target.value })}
                      placeholder="Escribe la pregunta"
                      rows={Math.max(1, Math.ceil(q.texto.length / 60))}
                      className="min-w-[220px] flex-1 resize-none rounded-md border-b-2 border-primary bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none"
                      aria-label="Pregunta"
                    />
                    <label className="relative">
                      <span className="sr-only">Tipo de pregunta</span>
                      <select
                        value={q.tipo}
                        disabled={fijo}
                        onChange={(e) => {
                          const tipo = e.target.value as TipoPregunta;
                          ponerPregunta(i, j, { tipo, opciones: tipo === "opciones" ? (q.opciones?.length ? q.opciones : ["Opción 1", "Opción 2"]) : undefined });
                          if (tipo === "escala" && s.etiquetas.length < 2) ponerSeccion(i, { etiquetas: [...FRECUENCIA_5] });
                        }}
                        className={`${inputBase} w-52`}
                      >
                        {TIPOS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.t}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="ml-6 mt-1 text-xs text-gray-400">{T.ayuda}</p>

                  <div className="ml-6 mt-3">
                    {q.tipo === "opciones" ? (
                      <EditorOpciones opciones={q.opciones ?? []} fijo={fijo} onChange={(opciones) => ponerPregunta(i, j, { opciones })} />
                    ) : (
                      <div className="pointer-events-none opacity-70">
                        <PreguntaForm q={{ ...q, texto: "", obligatoria: false }} etiquetas={s.etiquetas} valor={undefined} poner={() => undefined} />
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-gray-100 pt-3">
                    <button type="button" className={iconoBtn} disabled={fijo || j === 0} onClick={() => ponerSeccion(i, { preguntas: mover(s.preguntas, j, -1) })} title="Subir">
                      <ArrowUp size={16} />
                    </button>
                    <button type="button" className={iconoBtn} disabled={fijo || j === s.preguntas.length - 1} onClick={() => ponerSeccion(i, { preguntas: mover(s.preguntas, j, 1) })} title="Bajar">
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className={iconoBtn}
                      disabled={fijo}
                      onClick={() => {
                        const copia = { ...structuredClone(q), id: nuevoId("q") };
                        ponerSeccion(i, { preguntas: [...s.preguntas.slice(0, j + 1), copia, ...s.preguntas.slice(j + 1)] });
                        setActiva(copia.id);
                      }}
                      title="Duplicar"
                    >
                      <CopyPlus size={16} />
                    </button>
                    <button
                      type="button"
                      className={iconoBtn}
                      disabled={fijo || s.preguntas.length < 2}
                      onClick={() => {
                        ponerSeccion(i, { preguntas: s.preguntas.filter((_, k) => k !== j) });
                        setActiva(null);
                      }}
                      title="Eliminar pregunta"
                    >
                      <Trash2 size={16} />
                    </button>
                    <span className="mx-2 h-5 w-px bg-gray-200" />
                    <Interruptor activo={q.obligatoria} onChange={(v) => ponerPregunta(i, j, { obligatoria: v })} texto="Obligatoria" />
                    <button type="button" onClick={() => setActiva(null)} className="ml-2 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-indigo-50">
                      Listo
                    </button>
                  </div>
                </section>
              );
            })}

            {!fijo &&
              (agregando === s.id ? (
                <div className="rounded-xl border border-dashed border-primary/40 bg-white p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-800">Nueva pregunta en «{s.titulo}»</p>
                    <button type="button" onClick={() => setAgregando(null)} className={iconoBtn} title="Cancelar">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TIPOS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => agregarPregunta(i, t.id)}
                        title={t.ayuda}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:border-primary hover:bg-indigo-50 hover:text-primary"
                      >
                        <t.icono size={15} /> {t.t}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAgregando(s.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-indigo-50"
                >
                  <Plus size={16} /> Agregar pregunta a «{s.titulo}»
                </button>
              ))}
          </div>
        );
      })}

      {!fijo && (
        <button
          type="button"
          onClick={() => {
            const id = nuevoId("s");
            ponerIns({
              secciones: [
                ...ins.secciones,
                { id, titulo: "Nueva sección", instrucciones: "Tu profesor o profesora:", etiquetas: [...FRECUENCIA_5], categoria: true, preguntas: [{ id: nuevoId("q"), texto: "", tipo: "escala", obligatoria: true }] },
              ],
            });
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-gray-300 py-4 text-sm font-medium text-gray-600 hover:border-primary hover:text-primary"
        >
          <Plus size={16} /> Agregar sección
        </button>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold text-gray-900">Firma de los oficios</p>
        <p className="text-xs text-gray-500">Quien firma el informe de resultados y el oficio sin respuestas.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-700">Nombre</span>
            <input value={p.firma.nombre} onChange={(e) => onChange({ ...p, firma: { ...p.firma, nombre: e.target.value } })} className={`${inputBase} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="text-gray-700">Cargo</span>
            <input value={p.firma.cargo} onChange={(e) => onChange({ ...p, firma: { ...p.firma, cargo: e.target.value } })} className={`${inputBase} mt-1`} />
          </label>
        </div>
      </section>
    </div>
  );
}

function Interruptor({ activo, onChange, texto, ayuda, deshabilitado }: { activo: boolean; onChange: (v: boolean) => void; texto: string; ayuda?: string; deshabilitado?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-2 text-sm text-gray-700 ${deshabilitado ? "opacity-50" : "cursor-pointer"}`} title={ayuda}>
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        disabled={deshabilitado}
        onClick={() => onChange(!activo)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${activo ? "bg-primary" : "bg-gray-300"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${activo ? "left-[18px]" : "left-0.5"}`} />
      </button>
      <span>
        {texto}
        {ayuda && <span className="block text-xs text-gray-400">{ayuda}</span>}
      </span>
    </label>
  );
}

function EditorOpciones({ opciones, fijo, onChange }: { opciones: string[]; fijo: boolean; onChange: (o: string[]) => void }) {
  return (
    <div className="space-y-1.5">
      {opciones.map((o, k) => (
        <div key={k} className="flex items-center gap-2">
          <span className="h-4 w-4 shrink-0 rounded-full border-2 border-gray-300" />
          <input
            value={o}
            onChange={(e) => onChange(opciones.map((x, m) => (m === k ? e.target.value : x)))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !fijo) {
                e.preventDefault();
                onChange([...opciones.slice(0, k + 1), "", ...opciones.slice(k + 1)]);
              }
            }}
            placeholder={`Opción ${k + 1}`}
            className="flex-1 border-b border-transparent bg-transparent py-1 text-sm outline-none hover:border-gray-300 focus:border-primary"
            aria-label={`Opción ${k + 1}`}
          />
          <button type="button" className={iconoBtn} disabled={fijo || opciones.length <= 2} onClick={() => onChange(opciones.filter((_, m) => m !== k))} title="Quitar opción">
            <X size={15} />
          </button>
        </div>
      ))}
      {!fijo && (
        <button type="button" onClick={() => onChange([...opciones, `Opción ${opciones.length + 1}`])} className="ml-6 text-sm text-primary hover:underline">
          Agregar opción
        </button>
      )}
    </div>
  );
}

function VistaPrevia({ ins }: { ins: Instrumento }) {
  const [valores, setValores] = useState<Record<string, number | string>>({});
  return (
    <div className="mx-auto max-w-3xl space-y-4 rounded-2xl bg-gray-50 p-4">
      <section className="rounded-xl border-t-8 border-guinda bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-normal text-gray-900">{ins.titulo}</h2>
        {ins.descripcion.split("\n").map((t, i) => (
          <p key={i} className="mt-3 text-sm leading-relaxed text-gray-600">
            {t}
          </p>
        ))}
      </section>
      <section className="rounded-xl bg-white p-6 text-sm text-gray-500 shadow-sm">Aquí el alumno elige su programa, el profesor y la asignatura.</section>
      {ins.secciones.map((s) => (
        <SeccionForm key={s.id} s={s} valores={valores} poner={(id, v) => setValores((x) => ({ ...x, [id]: v }))} />
      ))}
    </div>
  );
}
