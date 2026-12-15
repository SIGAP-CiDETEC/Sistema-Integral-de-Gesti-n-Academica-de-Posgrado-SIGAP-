"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Download, FileText, Loader2, MessageSquareText, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Aviso, Etiqueta, Kpi, Tarjeta, botonPrimario, botonSecundario, inputBase } from "@/components/posgrado/ui";
import { notificar } from "@/lib/avisos-ui";
import { descargarCsv } from "@/lib/csv";
import { MODO_API } from "@/lib/api";
import { borrarRespuesta, generarRespuestasPrueba, leerRespuestas } from "@/lib/evaluacion-docente/datos";
import { descargarBlob, generarOficios, nombreArchivo } from "@/lib/evaluacion-docente/pdf";
import { calcularPorDocente, categoriasDe, formatear, type ResultadoCurso, type ResultadoDocente } from "@/lib/evaluacion-docente/resultados";
import { siglasPrograma, type PeriodoED, type RespuestaED } from "@/lib/evaluacion-docente/tipos";
import { OficiosFirmados } from "./OficiosFirmados";

const tono = (x: number | null) => (x === null ? "text-gray-400" : x >= 9 ? "text-emerald-700" : x >= 8 ? "text-gray-900" : x >= 7 ? "text-amber-700" : "text-red-700");

/**
 * Resultados de la evaluación docente de un periodo: promedio de 0 a 10 por categoría de cada unidad de aprendizaje,
 * respuestas contra alumnos inscritos, observaciones y los oficios para cada docente (informe o sin respuestas).
 */
export function ResultadosEvaluacion({ p, puedeBorrar }: { p: PeriodoED; puedeBorrar: boolean }) {
  const [resp, setResp] = useState<RespuestaED[] | null>(null);
  const [error, setError] = useState("");
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState("");
  const [generando, setGenerando] = useState("");

  const cargar = useCallback(() => {
    leerRespuestas(p.periodo)
      .then((r) => {
        setError("");
        setResp(r);
      })
      .catch((e: Error) => setError(e.message));
  }, [p.periodo]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const cats = useMemo(() => categoriasDe(p), [p]);
  const docentes = useMemo(() => (resp ? calcularPorDocente(p, resp) : []), [p, resp]);

  if (error) return <Aviso tono="error" titulo="No se pudieron cargar las respuestas">{error}</Aviso>;
  if (!resp)
    return (
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 size={15} className="animate-spin" /> Cargando respuestas…
      </p>
    );

  const cursos = docentes.flatMap((d) => d.cursos);
  const evaluados = cursos.filter((c) => c.respuestas > 0).length;
  const conRespuestas = docentes.filter((d) => d.respuestas > 0);
  const sinRespuestas = docentes.filter((d) => d.respuestas === 0);
  const totalResp = cursos.reduce((a, c) => a + c.respuestas, 0);
  const visibles = docentes.filter((d) => !filtro || `${d.docente} ${d.cursos.map((c) => c.curso.ua).join(" ")}`.toLowerCase().includes(filtro.toLowerCase()));

  const oficios = async (lista: ResultadoDocente[], nombre: string, clave: string) => {
    setGenerando(clave);
    try {
      descargarBlob(await generarOficios(p, lista, nombre), `${nombre}.pdf`);
    } catch (e) {
      notificar(e instanceof Error ? e.message : "No se pudo generar el PDF");
    } finally {
      setGenerando("");
    }
  };

  const csv = () =>
    descargarCsv(
      `Evaluacion_docente_${p.periodo}.csv`,
      ["Docente", "Programa", "Unidad de aprendizaje", "Clave", ...cats.map((c) => c.titulo), "Evaluación global", "Recomendaría (0-10)", "Alumnos inscritos", "Alumnos que contestaron"],
      docentes.flatMap((d) =>
        d.cursos.map((c) => [d.docente, c.curso.programa, c.curso.ua, c.curso.clave, ...cats.map((k) => formatear(c.categorias[k.id], 2)), formatear(c.global, 2), formatear(c.recomendacion, 2), c.curso.inscritos, c.respuestas]),
      ),
    );

  const alternar = (k: string) =>
    setAbiertos((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const quitar = async (id: string) => {
    if (!window.confirm("¿Borrar esta respuesta? Úsalo solo para respuestas de prueba o duplicadas; no se puede deshacer.")) return;
    try {
      await borrarRespuesta(p.periodo, id);
      setResp((r) => (r ?? []).filter((x) => x.id !== id));
      notificar("Respuesta borrada.", "exito");
    } catch (e) {
      notificar(e instanceof Error ? e.message : "No se pudo borrar");
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi valor={totalResp} etiqueta="Respuestas recibidas" color="text-primary" />
        <Kpi valor={`${evaluados} / ${cursos.length}`} etiqueta="Unidades de aprendizaje con respuestas" color="text-navy-800" />
        <Kpi valor={conRespuestas.length} etiqueta="Docentes con evaluación (informe)" color="text-emerald-700" />
        <Kpi valor={sinRespuestas.length} etiqueta="Docentes sin respuestas (oficio)" color="text-amber-700" />
      </div>

      <Tarjeta
        titulo="Resultados por docente"
        accion={
          <div className="flex flex-wrap gap-2">
            {!MODO_API && puedeBorrar && (
              <button
                type="button"
                onClick={() => {
                  try {
                    const n = generarRespuestasPrueba(p.periodo);
                    notificar(`Se agregaron ${n} respuestas de prueba.`, "exito");
                    cargar();
                  } catch (e) {
                    notificar(e instanceof Error ? e.message : "No se pudieron generar");
                  }
                }}
                className={botonSecundario}
                title="Solo en la demostración"
              >
                <Sparkles size={15} /> Respuestas de prueba
              </button>
            )}
            <button type="button" onClick={cargar} className={botonSecundario}>
              <RefreshCw size={15} /> Actualizar
            </button>
            <button type="button" onClick={csv} className={botonSecundario}>
              <Download size={15} /> CSV
            </button>
            <button type="button" disabled={!docentes.length || !!generando} onClick={() => oficios(docentes, `Evaluacion_docente_${p.periodo}_oficios`, "todos")} className={botonPrimario}>
              {generando === "todos" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Oficios de todos (PDF)
            </button>
          </div>
        }
      >
        <p className="mb-3 text-xs text-gray-500">
          Escala de 0 a 10: las preguntas de escala se convierten en proporción (en la de 1 a 5 valen el doble) y las de Sí/No valen 10 (Sí) o 0 (No). La evaluación global es el promedio de las categorías. A quien no tiene
          respuestas le toca el oficio sin respuestas.
        </p>
        <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar docente o unidad de aprendizaje…" className={`${inputBase} mb-3 max-w-sm`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                <th className="py-2 pr-2 font-medium">Docente / unidad de aprendizaje</th>
                {cats.map((c) => (
                  <th key={c.id} className="px-1 py-2 text-center font-medium">
                    {c.titulo}
                  </th>
                ))}
                <th className="px-1 py-2 text-center font-medium">Global</th>
                <th className="px-1 py-2 text-center font-medium">Contestaron</th>
                <th className="py-2 pl-2 text-right font-medium">Oficio</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((d) => {
                const k = d.docente;
                const abierto = abiertos.has(k);
                const inscritos = d.cursos.reduce((a, c) => a + c.curso.inscritos, 0);
                return (
                  <Fragment key={k}>
                    <tr className="border-b border-gray-100 bg-gray-50/60">
                      <td className="py-2 pr-2">
                        <button type="button" onClick={() => alternar(k)} className="flex items-center gap-1.5 text-left font-medium text-gray-900">
                          {abierto ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          {d.docente}
                        </button>
                        <span className="ml-6 text-xs text-gray-500">{d.cursos.length} unidad(es) de aprendizaje</span>
                      </td>
                      <td colSpan={cats.length} />
                      <td className={`px-1 py-2 text-center font-semibold ${tono(d.global)}`}>{formatear(d.global)}</td>
                      <td className="px-1 py-2 text-center text-gray-700">
                        {d.respuestas} / {inscritos}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          disabled={!!generando}
                          onClick={() => oficios([d], nombreArchivo(d.nombre), k)}
                          className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          title={d.respuestas ? "Informe de resultados" : "Oficio sin respuestas"}
                        >
                          {generando === k ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
                          {d.respuestas ? "Informe" : "Sin respuestas"}
                        </button>
                      </td>
                    </tr>
                    {abierto &&
                      d.cursos.map((c) => (
                        <FilaCurso key={c.curso.id} c={c} cats={cats.map((x) => x.id)} resp={resp} abierto={abiertos.has(c.curso.id)} alternar={() => alternar(c.curso.id)} quitar={puedeBorrar ? quitar : undefined} />
                      ))}
                  </Fragment>
                );
              })}
              {!visibles.length && (
                <tr>
                  <td colSpan={cats.length + 4} className="py-6 text-center text-sm text-gray-500">
                    {docentes.length ? "Ningún docente coincide con la búsqueda." : "Aún no hay unidades de aprendizaje en la encuesta."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      {MODO_API && <OficiosFirmados periodo={p.periodo} />}
    </div>
  );
}

function FilaCurso({ c, cats, resp, abierto, alternar, quitar }: { c: ResultadoCurso; cats: string[]; resp: RespuestaED[]; abierto: boolean; alternar: () => void; quitar?: (id: string) => void }) {
  const propias = resp.filter((r) => r.cursoId === c.curso.id);
  return (
    <>
      <tr className="border-b border-gray-100">
        <td className="py-2 pl-6 pr-2">
          <p className="text-gray-900">{c.curso.ua}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
            <Etiqueta>{siglasPrograma(c.curso.programa)}</Etiqueta> {c.curso.clave}
            {c.respuestas > 0 && (
              <button type="button" onClick={alternar} className="inline-flex items-center gap-1 text-primary hover:underline">
                <MessageSquareText size={12} /> {abierto ? "Ocultar" : "Ver"} respuestas{c.comentarios.length ? ` y ${c.comentarios.length} observación(es)` : ""}
              </button>
            )}
          </p>
        </td>
        {cats.map((k) => (
          <td key={k} className={`px-1 py-2 text-center ${tono(c.categorias[k])}`}>
            {formatear(c.categorias[k])}
          </td>
        ))}
        <td className={`px-1 py-2 text-center font-medium ${tono(c.global)}`}>{formatear(c.global)}</td>
        <td className="px-1 py-2 text-center text-gray-700">
          {c.respuestas} / {c.curso.inscritos}
        </td>
        <td />
      </tr>
      {abierto && (
        <tr className="border-b border-gray-100 bg-indigo-50/30">
          <td colSpan={cats.length + 4} className="px-6 py-3">
            {c.recomendacion !== null && <p className="mb-2 text-xs text-gray-700">Recomendaría tomar un curso con el profesor: {formatear(c.recomendacion)} de 10 en promedio.</p>}
            <ul className="space-y-1.5">
              {propias.map((r, i) => {
                const textos = Object.values(r.valores).filter((v): v is string => typeof v === "string" && !!v.trim());
                return (
                  <li key={r.id} className="flex items-start gap-2 text-xs text-gray-700">
                    <span className="shrink-0 text-gray-400">#{i + 1} · {new Date(r.creadoEn).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span>
                    <span className="flex-1">{textos.length ? textos.map((t, k) => <span key={k} className="block italic">“{t}”</span>) : <span className="text-gray-400">Sin observaciones</span>}</span>
                    {quitar && (
                      <button type="button" onClick={() => quitar(r.id)} title="Borrar esta respuesta" className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-700">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}
