"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, FileUp, Loader2, Lock, LockOpen, Plus, Save } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Aviso, Etiqueta, Tarjeta, botonPrimario, botonSecundario, inputBase } from "@/components/posgrado/ui";
import { MODO_API } from "@/lib/api";
import { notificar } from "@/lib/avisos-ui";
import { enlaceEncuesta, guardarPeriodo, leerConfig, type ConfigServidor } from "@/lib/evaluacion-docente/datos";
import { leerPreacta, type LecturaPreacta } from "@/lib/evaluacion-docente/preacta";
import {
  PROGRAMAS_CIDETEC,
  idCurso,
  ordenPrograma,
  periodoNuevo,
  siglasPrograma,
  validarInstrumento,
  type Curso,
  type PeriodoED,
} from "@/lib/evaluacion-docente/tipos";
import { EditorFormulario } from "./EditorFormulario";
import { ResultadosEvaluacion } from "./Resultados";

type Pestana = "unidades" | "formulario" | "resultados";
const PESTANAS: { id: Pestana; t: string }[] = [
  { id: "unidades", t: "Unidades de aprendizaje" },
  { id: "formulario", t: "Formulario" },
  { id: "resultados", t: "Resultados y oficios" },
];

/** Carga de la configuración para Posgrado y Subdirección. */
export function useConfigED() {
  const [config, setConfig] = useState<ConfigServidor | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    leerConfig()
      .then(setConfig)
      .catch((e: Error) => setError(e.message));
  }, []);
  return { config, setConfig, error };
}

export function SelectorPeriodo({ config, periodo, onChange }: { config: ConfigServidor; periodo: string; onChange: (p: string) => void }) {
  const lista = Object.keys(config.periodos).sort((a, b) => b.slice(1).localeCompare(a.slice(1)) || b.localeCompare(a));
  if (lista.length < 2) return null;
  return (
    <select value={periodo} onChange={(e) => onChange(e.target.value)} className={`${inputBase} w-auto`} aria-label="Semestre">
      {lista.map((p) => (
        <option key={p} value={p}>
          Semestre {p}
          {p === config.actual ? " (actual)" : ""}
        </option>
      ))}
    </select>
  );
}

/**
 * Evaluación docente (Posgrado): carga las unidades de aprendizaje y docentes del preacta del semestre, ajusta el
 * formulario, abre o cierra la encuesta y comparte el enlace; consulta resultados y genera los oficios.
 */
export function EvaluacionDocentePosgrado() {
  const { config, setConfig, error } = useConfigED();
  const [elegido, setPeriodo] = useState("");
  /** Cambios sin guardar del semestre elegido (null: sin cambios). */
  const [editado, setBorrador] = useState<PeriodoED | null>(null);
  const [pestana, setPestana] = useState<Pestana>("unidades");
  const [guardando, setGuardando] = useState(false);
  const [lectura, setLectura] = useState<{ l: LecturaPreacta; archivo: string } | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  if (!config)
    return error ? (
      <Aviso tono="error" titulo="No se pudo cargar la evaluación docente">
        {error}
      </Aviso>
    ) : (
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 size={15} className="animate-spin" /> Cargando…
      </p>
    );

  const periodo = elegido || config.actual || Object.keys(config.periodos)[0] || "";
  const guardado = periodo ? config.periodos[periodo] : undefined;
  const borrador = editado ?? guardado ?? null;
  const respuestas = config.respuestas[periodo] ?? 0;
  const cambios = !!editado && JSON.stringify(editado) !== JSON.stringify(guardado);
  const esActual = periodo === config.actual;

  const guardar = async (p: PeriodoED, mensaje = "Evaluación docente guardada.") => {
    if (p.instrumento) {
      const e = validarInstrumento(p.instrumento);
      if (e) return notificar(e);
    }
    setGuardando(true);
    try {
      // Un semestre nuevo (o el primero) pasa a ser el actual; guardar uno anterior no lo cambia
      const c = await guardarPeriodo(p, !config.actual || !config.periodos[p.periodo] || p.periodo === config.actual);
      setConfig(c);
      setBorrador(null);
      setPeriodo(p.periodo);
      notificar(mensaje, "exito");
    } catch (e) {
      notificar(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  };

  const elegirArchivo = async (f: File | undefined) => {
    if (!f) return;
    setLeyendo(true);
    try {
      const l = await leerPreacta(f);
      if (!l.cursos.length) throw new Error("No se encontraron unidades de aprendizaje en el PDF. ¿Es el preacta grupal de la Dirección de Posgrado?");
      setLectura({ l, archivo: f.name });
    } catch (e) {
      notificar(e instanceof Error ? e.message : "No se pudo leer el preacta");
    } finally {
      setLeyendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };

  const aplicarLectura = () => {
    if (!lectura) return;
    const { l } = lectura;
    const per = (l.periodo || periodo).replace("-", "").toUpperCase();
    if (!/^[AB]\d{2}$/.test(per)) return notificar("No se reconoció el periodo del preacta (p. ej. B26)");
    const base = config.periodos[per] ?? (per === borrador?.periodo ? borrador : undefined) ?? periodoNuevo(per, borrador ?? config.periodos[config.actual]);
    const previos = new Map(base.cursos.map((c) => [c.id, c]));
    const cursos = l.cursos.map((c) => ({ ...c, incluir: previos.get(c.id)?.incluir ?? true }));
    // Las que ya tenían respuestas y no vienen en este preacta se conservan desmarcadas
    for (const c of base.cursos) if (!cursos.some((x) => x.id === c.id)) cursos.push({ ...c, incluir: false });
    const nuevo: PeriodoED = {
      ...base,
      nombre: l.nombrePeriodo || base.nombre,
      cursos: cursos.sort((a, b) => ordenPrograma(a.programa) - ordenPrograma(b.programa) || a.docente.localeCompare(b.docente, "es") || a.ua.localeCompare(b.ua, "es")),
      preacta: { archivo: lectura.archivo, paginas: l.paginas, excluidas: l.excluidas.length, el: new Date().toISOString() },
    };
    setLectura(null);
    void guardar(nuevo, `Preacta cargado: ${l.cursos.length} unidades de aprendizaje del semestre ${per}.`);
  };

  const enlace = enlaceEncuesta();

  return (
    <>
      <PageHeader
        titulo="Evaluación docente"
        subtitulo="Encuesta anónima de los alumnos inscritos para evaluar a cada docente en cada unidad de aprendizaje"
        periodo={<SelectorPeriodo config={config} periodo={periodo} onChange={(p) => (cambios && !window.confirm("Hay cambios sin guardar. ¿Cambiar de semestre?") ? undefined : (setPeriodo(p), setBorrador(null)))} />}
      />

      <input ref={archivo} type="file" accept="application/pdf" className="hidden" onChange={(e) => elegirArchivo(e.target.files?.[0])} />

      {!borrador && !lectura && (
        <Tarjeta titulo="Empieza con el preacta del semestre">
          <p className="text-sm text-gray-600">
            Sube el preacta grupal (PDF) que entrega la Dirección de Posgrado. SIGAP toma de cada acta el programa, la unidad de aprendizaje, su clave y el docente, y cuenta a los alumnos
            inscritos. La Reinscripción semestral no se toma como unidad de aprendizaje. Los nombres de los alumnos no se guardan.
          </p>
          <button type="button" onClick={() => archivo.current?.click()} disabled={leyendo} className={`${botonPrimario} mt-4`}>
            {leyendo ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />} Subir preacta (PDF)
          </button>
        </Tarjeta>
      )}

      {lectura && <RevisarLectura lectura={lectura.l} archivo={lectura.archivo} onCancelar={() => setLectura(null)} onAplicar={aplicarLectura} />}

      {borrador && !lectura && (
        <div className="space-y-5">
          <Tarjeta>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-gray-900">
                  Semestre {borrador.periodo} <span className="text-sm font-normal text-gray-500">{borrador.nombre}</span>
                  {guardado?.abierta ? <Etiqueta tono="bg-emerald-50 text-emerald-700">Abierta</Etiqueta> : <Etiqueta>Cerrada</Etiqueta>}
                  {!esActual && <Etiqueta tono="bg-amber-50 text-amber-800">Semestre anterior</Etiqueta>}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {borrador.cursos.filter((c) => c.incluir).length} unidades de aprendizaje en la encuesta · {new Set(borrador.cursos.filter((c) => c.incluir).map((c) => c.claveDocente || c.docente)).size} docentes ·{" "}
                  {respuestas} respuestas
                </p>
                {guardado?.preacta && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    Preacta: {guardado.preacta.archivo} ({guardado.preacta.paginas} páginas; {guardado.preacta.excluidas} de Reinscripción semestral sin contar)
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => archivo.current?.click()} disabled={leyendo} className={botonSecundario}>
                  {leyendo ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />} {borrador.cursos.length ? "Volver a cargar preacta" : "Subir preacta"}
                </button>
                {guardado && esActual && (
                  <button
                    type="button"
                    disabled={guardando || cambios || (!guardado.abierta && !guardado.cursos.some((c) => c.incluir))}
                    title={cambios ? "Guarda primero los cambios" : undefined}
                    onClick={() => {
                      if (guardado.abierta && !window.confirm("¿Cerrar la encuesta? Los alumnos ya no podrán contestar.")) return;
                      void guardar({ ...guardado, abierta: !guardado.abierta }, guardado.abierta ? "Encuesta cerrada." : "Encuesta abierta: ya se puede contestar con el enlace.");
                    }}
                    className={guardado.abierta ? botonSecundario : botonPrimario}
                  >
                    {guardado.abierta ? <Lock size={15} /> : <LockOpen size={15} />} {guardado.abierta ? "Cerrar encuesta" : "Abrir encuesta"}
                  </button>
                )}
              </div>
            </div>
            {guardado?.abierta && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50/70 p-3 text-sm">
                <span className="text-gray-700">Enlace para los alumnos:</span>
                <code className="rounded bg-white px-2 py-1 text-xs text-navy-800">{enlace}</code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(enlace).then(() => notificar("Enlace copiado.", "exito"))}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
                >
                  <Copy size={13} /> Copiar
                </button>
                <a href="/evaluacion-docente" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
                  <ExternalLink size={13} /> Abrir
                </a>
                <span className="w-full text-xs text-gray-500">
                  {MODO_API
                    ? "Cualquiera con el enlace puede contestar (como el formulario de Forms). Es anónima: no se guarda quién contestó."
                    : "Demostración: las respuestas se guardan en este navegador, así que la encuesta se contesta desde este mismo equipo."}
                </span>
              </div>
            )}
          </Tarjeta>

          <div className="flex flex-wrap gap-1 border-b border-gray-200">
            {PESTANAS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPestana(t.id)}
                className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${pestana === t.id ? "border-primary text-primary" : "border-transparent text-gray-600 hover:text-gray-900"}`}
              >
                {t.t}
              </button>
            ))}
          </div>

          {pestana !== "resultados" && cambios && (
            <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 shadow-sm">
              Hay cambios sin guardar.
              <div className="flex gap-2">
                <button type="button" onClick={() => setBorrador(null)} className={botonSecundario}>
                  Descartar
                </button>
                <button type="button" disabled={guardando} onClick={() => guardar(borrador)} className={botonPrimario}>
                  {guardando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Guardar
                </button>
              </div>
            </div>
          )}

          {pestana === "unidades" && <Unidades p={borrador} onChange={setBorrador} />}
          {pestana === "formulario" && <EditorFormulario p={borrador} respuestas={respuestas} onChange={setBorrador} />}
          {pestana === "resultados" && (guardado ? <ResultadosEvaluacion p={guardado} puedeBorrar /> : <Aviso tono="info" titulo="Guarda primero la evaluación" />)}
        </div>
      )}
    </>
  );
}

function RevisarLectura({ lectura, archivo, onCancelar, onAplicar }: { lectura: LecturaPreacta; archivo: string; onCancelar: () => void; onAplicar: () => void }) {
  const porPrograma = PROGRAMAS_CIDETEC.map((p) => ({ ...p, n: lectura.cursos.filter((c) => siglasPrograma(c.programa) === p.siglas).length })).filter((p) => p.n);
  const otros = lectura.cursos.filter((c) => ordenPrograma(c.programa) === 99).length;
  return (
    <Tarjeta titulo={`Preacta leído: ${archivo}`}>
      <ul className="space-y-1 text-sm text-gray-700">
        <li>
          Semestre <b>{lectura.periodo || "sin reconocer"}</b> {lectura.nombrePeriodo && `(${lectura.nombrePeriodo})`} · {lectura.paginas} páginas · {lectura.actas.length} actas
        </li>
        <li>
          <b>{lectura.cursos.length}</b> unidades de aprendizaje con su docente ({new Set(lectura.cursos.map((c) => c.claveDocente || c.docente)).size} docentes):{" "}
          {porPrograma.map((p) => `${p.siglas} ${p.n}`).join(" · ")}
          {otros ? ` · otros ${otros}` : ""}
        </li>
        <li>{lectura.excluidas.length} acta(s) de Reinscripción semestral no se toman en cuenta.</li>
        {lectura.sinLeer.length > 0 && <li className="text-amber-800">No se pudieron leer las páginas {lectura.sinLeer.join(", ")}; revisa que no falte alguna unidad.</li>}
      </ul>
      <p className="mt-3 text-xs text-gray-500">Al guardar, las unidades que ya estaban conservan si entran o no a la encuesta; después puedes desmarcar las que no se evalúan.</p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onAplicar} className={botonPrimario}>
          <Save size={15} /> Guardar unidades de aprendizaje
        </button>
        <button type="button" onClick={onCancelar} className={botonSecundario}>
          Cancelar
        </button>
      </div>
    </Tarjeta>
  );
}

function Unidades({ p, onChange }: { p: PeriodoED; onChange: (p: PeriodoED) => void }) {
  const [filtro, setFiltro] = useState("");
  const [nuevo, setNuevo] = useState({ programa: PROGRAMAS_CIDETEC[0].nombre, ua: "", clave: "", docente: "", inscritos: "" });
  const poner = (id: string, cambio: Partial<Curso>) => onChange({ ...p, cursos: p.cursos.map((c) => (c.id === id ? { ...c, ...cambio } : c)) });
  const visibles = p.cursos.filter((c) => !filtro || `${c.programa} ${c.ua} ${c.clave} ${c.docente}`.toLowerCase().includes(filtro.toLowerCase()));
  const agregar = () => {
    if (!nuevo.ua.trim() || !nuevo.docente.trim()) return notificar("Escribe la unidad de aprendizaje y el docente");
    const id = idCurso(nuevo.programa, nuevo.clave || nuevo.ua, "", nuevo.docente);
    if (p.cursos.some((c) => c.id === id)) return notificar("Esa unidad de aprendizaje con ese docente ya está");
    onChange({
      ...p,
      cursos: [...p.cursos, { id, programa: nuevo.programa, ua: nuevo.ua.trim(), clave: nuevo.clave.trim(), docente: nuevo.docente.trim().toUpperCase(), claveDocente: "", inscritos: Math.max(0, parseInt(nuevo.inscritos) || 0), incluir: true }],
    });
    setNuevo({ ...nuevo, ua: "", clave: "", docente: "", inscritos: "" });
  };
  return (
    <Tarjeta
      titulo={`Unidades de aprendizaje (${p.cursos.filter((c) => c.incluir).length} de ${p.cursos.length} en la encuesta)`}
      accion={
        <div className="flex gap-2">
          <button type="button" onClick={() => onChange({ ...p, cursos: p.cursos.map((c) => ({ ...c, incluir: true })) })} className={botonSecundario}>
            Marcar todas
          </button>
        </div>
      }
    >
      <p className="mb-3 text-xs text-gray-500">
        Así aparecen en el formulario: «Unidad de aprendizaje.- DOCENTE», agrupadas por programa. Desmarca las que no se evalúan (p. ej. actividades complementarias o estancias, si así se
        decide).
      </p>
      <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar…" className={`${inputBase} mb-3 max-w-sm`} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="py-2 pr-2 font-medium">En la encuesta</th>
              <th className="py-2 pr-2 font-medium">Programa</th>
              <th className="py-2 pr-2 font-medium">Unidad de aprendizaje</th>
              <th className="py-2 pr-2 font-medium">Clave</th>
              <th className="py-2 pr-2 font-medium">Docente</th>
              <th className="py-2 text-right font-medium">Inscritos</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((c) => (
              <tr key={c.id} className={`border-b border-gray-100 ${c.incluir ? "" : "text-gray-400"}`}>
                <td className="py-1.5 pr-2">
                  <input type="checkbox" checked={c.incluir} onChange={(e) => poner(c.id, { incluir: e.target.checked })} className="h-4 w-4 accent-primary" aria-label={`Incluir ${c.ua}`} />
                </td>
                <td className="py-1.5 pr-2">
                  <Etiqueta>{siglasPrograma(c.programa)}</Etiqueta>
                </td>
                <td className="py-1.5 pr-2">{c.ua}</td>
                <td className="py-1.5 pr-2 text-xs">{c.clave}</td>
                <td className="py-1.5 pr-2 text-xs">{c.docente}</td>
                <td className="py-1.5 text-right">{c.inscritos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="mt-4 rounded-lg border border-gray-200 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-gray-800">Agregar una unidad de aprendizaje a mano</summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select value={nuevo.programa} onChange={(e) => setNuevo({ ...nuevo, programa: e.target.value })} className={inputBase}>
            {PROGRAMAS_CIDETEC.map((x) => (
              <option key={x.siglas} value={x.nombre}>
                {x.siglas}
              </option>
            ))}
          </select>
          <input value={nuevo.ua} onChange={(e) => setNuevo({ ...nuevo, ua: e.target.value })} placeholder="Unidad de aprendizaje" className={inputBase} />
          <input value={nuevo.clave} onChange={(e) => setNuevo({ ...nuevo, clave: e.target.value })} placeholder="Clave" className={inputBase} />
          <input value={nuevo.docente} onChange={(e) => setNuevo({ ...nuevo, docente: e.target.value })} placeholder="Docente (DR. NOMBRE APELLIDOS)" className={inputBase} />
          <div className="flex gap-2">
            <input value={nuevo.inscritos} onChange={(e) => setNuevo({ ...nuevo, inscritos: e.target.value })} placeholder="Inscritos" inputMode="numeric" className={inputBase} />
            <button type="button" onClick={agregar} className={botonSecundario} aria-label="Agregar">
              <Plus size={15} />
            </button>
          </div>
        </div>
      </details>
    </Tarjeta>
  );
}
