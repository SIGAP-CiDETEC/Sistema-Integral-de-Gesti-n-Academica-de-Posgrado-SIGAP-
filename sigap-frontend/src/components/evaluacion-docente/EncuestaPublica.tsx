"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Loader2, Send } from "lucide-react";
import { Logos } from "@/components/Logos";
import { enviarRespuesta, leerEncuesta, type EncuestaPublica as Encuesta } from "@/lib/evaluacion-docente/datos";
import { nombreSinGrado, ordenPrograma, validarRespuesta, type Pregunta, type Seccion } from "@/lib/evaluacion-docente/tipos";

const CLAVE_HECHAS = "sigap-evaluacion-docente-hechas";
const leerHechas = (periodo: string): string[] => {
  try {
    return (JSON.parse(localStorage.getItem(CLAVE_HECHAS) ?? "{}") as Record<string, string[]>)[periodo] ?? [];
  } catch {
    return [];
  }
};
const marcarHecha = (periodo: string, id: string) => {
  try {
    const todo = JSON.parse(localStorage.getItem(CLAVE_HECHAS) ?? "{}") as Record<string, string[]>;
    localStorage.setItem(CLAVE_HECHAS, JSON.stringify({ ...todo, [periodo]: [...new Set([...(todo[periodo] ?? []), id])] }));
  } catch {
    /* ignorar */
  }
};

const marco = "mx-auto w-full max-w-3xl";

/**
 * Formulario público de la evaluación docente (reemplaza al de Microsoft Forms): el alumno elige su programa y la
 * «Asignatura - Profesor» y contesta. Es anónimo: no pide sesión ni guarda quién contestó.
 */
export function EncuestaPublica() {
  const [e, setE] = useState<Encuesta | null>(null);
  const [error, setError] = useState("");
  const [programa, setPrograma] = useState("");
  const [docente, setDocente] = useState("");
  const [cursoId, setCursoId] = useState("");
  const [valores, setValores] = useState<Record<string, number | string>>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [enviada, setEnviada] = useState(false);
  const [hechas, setHechas] = useState<string[]>([]);

  useEffect(() => {
    leerEncuesta()
      .then((x) => {
        setE(x);
        setHechas(leerHechas(x.periodo));
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const programas = useMemo(() => (e?.abierta ? [...new Set(e.cursos.map((c) => c.programa))].sort((a, b) => ordenPrograma(a) - ordenPrograma(b)) : []), [e]);
  const delPrograma = useMemo(() => (e?.abierta ? e.cursos.filter((c) => c.programa === programa) : []), [e, programa]);
  const docentes = useMemo(() => [...new Set(delPrograma.map((c) => c.docente))].sort((a, b) => nombreSinGrado(a).localeCompare(nombreSinGrado(b), "es")), [delPrograma]);
  const materias = useMemo(() => delPrograma.filter((c) => c.docente === docente).sort((a, b) => a.ua.localeCompare(b.ua, "es")), [delPrograma, docente]);

  if (error)
    return (
      <Pantalla>
        <p className="text-sm text-red-700">{error}</p>
      </Pantalla>
    );
  if (!e)
    return (
      <Pantalla>
        <p className="flex items-center justify-center gap-2 text-sm text-gray-500">
          <Loader2 size={15} className="animate-spin" /> Cargando…
        </p>
      </Pantalla>
    );
  if (!e.abierta)
    return (
      <Pantalla>
        <h1 className="text-lg font-semibold text-gray-900">Evaluación docente</h1>
        <p className="mt-2 text-sm text-gray-600">La evaluación docente{e.periodo ? ` del semestre ${e.periodo}` : ""} no está abierta en este momento.</p>
      </Pantalla>
    );

  const encuesta = e;
  const curso = encuesta.cursos.find((c) => c.id === cursoId);
  const poner = (id: string, v: number | string) => setValores((x) => ({ ...x, [id]: v }));

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setAviso("");
    if (!curso) return setAviso("Elige tu programa, el profesor y la asignatura que vas a evaluar.");
    const limpios = Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== "" && !(typeof v === "string" && !v.trim())));
    const problema = validarRespuesta(encuesta.instrumento, limpios);
    if (problema) {
      setAviso(problema);
      const id = encuesta.instrumento.secciones.flatMap((s) => s.preguntas).find((q) => q.obligatoria && limpios[q.id] === undefined)?.id;
      if (id) document.getElementById(`pregunta-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setEnviando(true);
    try {
      await enviarRespuesta(curso.id, limpios);
      marcarHecha(encuesta.periodo, curso.id);
      setHechas(leerHechas(encuesta.periodo));
      setEnviada(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "No se pudo enviar");
    } finally {
      setEnviando(false);
    }
  };

  if (enviada && curso)
    return (
      <Pantalla>
        <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
        <h1 className="mt-3 text-lg font-semibold text-gray-900">¡Gracias! Tu evaluación se registró</h1>
        <p className="mt-2 text-sm text-gray-600">
          {curso.ua} · {curso.docente}
        </p>
        <p className="mt-1 text-xs text-gray-500">Es anónima: no se guarda quién la contestó.</p>
        <button
          type="button"
          onClick={() => {
            setEnviada(false);
            setCursoId("");
            setValores({});
          }}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          <ClipboardCheck size={16} /> Evaluar otra asignatura
        </button>
      </Pantalla>
    );

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <form onSubmit={enviar} className={`${marco} space-y-4`} noValidate>
        <section className="rounded-xl border-t-8 border-guinda bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <Logos size={44} />
          </div>
          <h1 className="mt-4 text-2xl font-normal text-gray-900">{encuesta.instrumento.titulo}</h1>
          <p className="mt-1 text-sm font-medium text-gray-700">
            Semestre {encuesta.periodo} · {encuesta.nombre}
          </p>
          {encuesta.instrumento.descripcion.split("\n").map((t, i) => (
            <p key={i} className="mt-3 text-sm leading-relaxed text-gray-600">
              {t}
            </p>
          ))}
          <p className="mt-3 text-xs text-red-700">* Obligatoria</p>
        </section>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-gray-900">Datos generales</h2>
          <fieldset className="mt-4">
            <legend className="text-sm font-medium text-gray-900">
              Programa académico <span className="text-red-700">*</span>
            </legend>
            <div className="mt-2 space-y-1.5">
              {programas.map((p) => (
                <label key={p} className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm text-gray-800 hover:bg-gray-50">
                  <input
                    type="radio"
                    name="programa"
                    checked={programa === p}
                    onChange={() => {
                      setPrograma(p);
                      setDocente("");
                      setCursoId("");
                    }}
                    className="mt-0.5 accent-primary"
                  />
                  {p}
                </label>
              ))}
            </div>
          </fieldset>
          {programa && (
            <label className="mt-5 block">
              <span className="text-sm font-medium text-gray-900">
                Profesor o profesora <span className="text-red-700">*</span>
              </span>
              <select
                value={docente}
                onChange={(x) => {
                  setDocente(x.target.value);
                  const unica = delPrograma.filter((c) => c.docente === x.target.value);
                  setCursoId(unica.length === 1 ? unica[0].id : "");
                }}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Elige al profesor o profesora…</option>
                {docentes.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}
          {docente && (
            <fieldset className="mt-5">
              <legend className="text-sm font-medium text-gray-900">
                Asignatura <span className="text-red-700">*</span>
              </legend>
              <div className="mt-2 space-y-1.5">
                {materias.map((c) => (
                  <label
                    key={c.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${cursoId === c.id ? "border-primary bg-indigo-50/60 text-gray-900" : "border-gray-200 text-gray-800 hover:bg-gray-50"}`}
                  >
                    <input type="radio" name="asignatura" checked={cursoId === c.id} onChange={() => setCursoId(c.id)} className="mt-0.5 shrink-0 accent-primary" />
                    <span>
                      {c.ua}
                      {hechas.includes(c.id) && <span className="ml-2 text-xs text-gray-500">(ya la evaluaste en este equipo)</span>}
                    </span>
                  </label>
                ))}
              </div>
              {cursoId && hechas.includes(cursoId) && (
                <span className="mt-1.5 block text-xs text-amber-800">Ya enviaste una evaluación de esta asignatura desde este equipo. Contéstala solo si es otra persona.</span>
              )}
            </fieldset>
          )}
        </section>

        {encuesta.instrumento.secciones.map((s) => (
          <SeccionForm key={s.id} s={s} valores={valores} poner={poner} />
        ))}

        {aviso && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{aviso}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={enviando} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-hover disabled:bg-gray-300">
            {enviando ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar evaluación
          </button>
        </div>
        <p className="pb-6 text-center text-xs text-gray-400">SIGAP · CIDETEC IPN · La evaluación es anónima y confidencial.</p>
      </form>
    </div>
  );
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-5 flex justify-center">
          <Logos size={48} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function SeccionForm({ s, valores, poner }: { s: Seccion; valores: Record<string, number | string>; poner: (id: string, v: number | string) => void }) {
  const conEscala = s.preguntas.some((q) => q.tipo === "escala");
  const conSiNo = s.preguntas.some((q) => q.tipo === "sino");
  return (
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <h2 className="font-semibold text-gray-900">{s.titulo}</h2>
      {(conEscala || conSiNo) && (
        <div className="mt-2 text-xs text-gray-600">
          <p>Responde las siguientes preguntas con la escala que a continuación se detalla:</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
            {conEscala &&
              s.etiquetas.map((t, i) => (
                <span key={i}>
                  <b>{i + 1}</b> {t !== String(i + 1) && t}
                </span>
              ))}
            {conSiNo && !conEscala && (
              <>
                <span>
                  <b>Sí</b>
                </span>
                <span>
                  <b>No</b>
                </span>
              </>
            )}
          </p>
        </div>
      )}
      {s.instrucciones && <p className="mt-3 text-sm font-medium text-gray-800">{s.instrucciones}</p>}
      <div className="mt-3 divide-y divide-gray-100">
        {s.preguntas.map((q) => (
          <PreguntaForm key={q.id} q={q} etiquetas={s.etiquetas} valor={valores[q.id]} poner={(v) => poner(q.id, v)} />
        ))}
      </div>
    </section>
  );
}

function Opcion({ activo, onClick, children, titulo }: { activo: boolean; onClick: () => void; children: React.ReactNode; titulo?: string }) {
  return (
    <button
      type="button"
      title={titulo}
      aria-pressed={activo}
      onClick={onClick}
      className={`min-w-10 rounded-lg border px-3 py-2 text-sm font-medium transition ${activo ? "border-primary bg-primary text-white" : "border-gray-300 bg-white text-gray-700 hover:border-primary/50 hover:bg-indigo-50/50"}`}
    >
      {children}
    </button>
  );
}

export function PreguntaForm({ q, etiquetas, valor, poner }: { q: Pregunta; etiquetas: string[]; valor: number | string | undefined; poner: (v: number | string) => void }) {
  return (
    <div id={`pregunta-${q.id}`} className="py-4">
      <p className="text-sm text-gray-900">
        {q.texto} {q.obligatoria && <span className="text-red-700">*</span>}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {q.tipo === "escala" &&
          etiquetas.map((_, k) => k + 1).map((v) => (
            <Opcion key={v} activo={valor === v} onClick={() => poner(v)} titulo={etiquetas[v - 1]}>
              {v}
              {etiquetas[v - 1] !== String(v) && <span className="ml-1 hidden font-normal sm:inline">{etiquetas[v - 1]}</span>}
            </Opcion>
          ))}
        {q.tipo === "sino" && (
          <>
            <Opcion activo={valor === 1} onClick={() => poner(1)}>
              Sí
            </Opcion>
            <Opcion activo={valor === 0} onClick={() => poner(0)}>
              No
            </Opcion>
          </>
        )}
        {q.tipo === "recomendacion" && (
          <div className="w-full">
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 11 }, (_, v) => (
                <Opcion key={v} activo={valor === v} onClick={() => poner(v)}>
                  {v}
                </Opcion>
              ))}
            </div>
            <p className="mt-1 flex max-w-md justify-between text-xs text-gray-500">
              <span>Nada probable</span>
              <span>Muy probable</span>
            </p>
          </div>
        )}
        {q.tipo === "opciones" && (
          <select
            value={typeof valor === "number" ? String(valor) : ""}
            onChange={(x) => poner(x.target.value === "" ? "" : Number(x.target.value))}
            className="w-full max-w-sm rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Selecciona la respuesta</option>
            {(q.opciones ?? []).map((o, i) => (
              <option key={i} value={i}>
                {o}
              </option>
            ))}
          </select>
        )}
        {q.tipo === "texto" && (
          <textarea
            value={typeof valor === "string" ? valor : ""}
            onChange={(x) => poner(x.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Escriba su respuesta"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        )}
      </div>
    </div>
  );
}
