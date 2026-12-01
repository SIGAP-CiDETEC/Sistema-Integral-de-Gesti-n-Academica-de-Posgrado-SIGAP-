"use client";

import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { Etiqueta, botonSecundario } from "@/components/posgrado/ui";
import { NOMBRE_NIVEL, NOMBRE_TIPO, aprobado, esCalculada, resultadoCalculada, revisionExamen, type PreguntaRevisada, type RevisionExamen as Revision } from "@/lib/examen";
import { formatoNumero, sustituir } from "@/lib/examen-tipos";
import { nombreArea, type AreaEvalId } from "@/lib/posgrado/datos";
import { Contenido } from "./Contenido";
import { ResponderPregunta, SIN_ORDEN } from "./ResponderPregunta";
import { VistaRespuestas } from "./VistaRespuestas";

const fechaHora = (s?: string) => (s ? new Date(s).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const redondear = (x: number) => Math.round(x * 100) / 100;
const sinContestar = (r: PreguntaRevisada["respuesta"]) => r === undefined || r === null || r === "" || (typeof r === "object" && !Object.values(r).some(Boolean));

function resultado(x: PreguntaRevisada): { t: string; tono: string } {
  if (x.obtenido >= 0.999) return { t: "Correcta", tono: "bg-emerald-50 text-emerald-700" };
  if (sinContestar(x.respuesta)) return { t: "Sin contestar", tono: "bg-gray-100 text-gray-600" };
  if (x.obtenido > 0) return { t: "Parcialmente correcta", tono: "bg-amber-50 text-amber-800" };
  return { t: "Incorrecta", tono: "bg-red-50 text-red-700" };
}

/**
 * El examen que presentó un aspirante, para aclaraciones: cada pregunta como la vio, lo que contestó, la respuesta
 * correcta y los puntos que obtuvo. Solo Posgrado y la Subdirección.
 */
export function RevisionExamen({ id, nombre, area, onCerrar }: { id: string; nombre: string; area: AreaEvalId; onCerrar: () => void }) {
  const [rev, setRev] = useState<Revision | null>(null);
  const [error, setError] = useState("");
  const [n, setN] = useState(0);
  const [soloErrores, setSoloErrores] = useState(false);

  useEffect(() => {
    let vivo = true;
    revisionExamen(id, area)
      .then((r) => {
        if (!vivo) return;
        setRev(r);
        setN(Math.max(0, r.intentos.length - 1));
      })
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : "No se pudo cargar el examen"));
    return () => {
      vivo = false;
    };
  }, [id, area]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const intento = rev?.intentos[n];
  const items = intento?.items ?? [];
  const errores = items.filter((x) => x.obtenido < 0.999).length;
  const visibles = items.map((x, i) => ({ x, i })).filter(({ x }) => !soloErrores || x.obtenido < 0.999);

  return (
    <div className="revision-examen fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8 print:static print:block print:bg-white print:p-0" role="dialog" aria-modal="true" aria-label={`Examen de ${nombre}`}>
      {/* Al imprimir solo sale el examen */}
      <style>{`@media print { body * { visibility: hidden; } .revision-examen, .revision-examen * { visibility: visible; } .revision-examen { position: absolute; inset: 0 auto auto 0; width: 100%; } }`}</style>
      <div className="w-full max-w-4xl rounded-xl bg-white shadow-xl print:max-w-none print:shadow-none">
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-3">
          <div>
            <h2 className="font-semibold text-gray-900">
              Examen de {nombreArea(area)} · {rev?.nombre || nombre}
            </h2>
            <p className="font-mono text-xs text-gray-500">{id}</p>
          </div>
          <span className="flex items-center gap-1 print:hidden">
            <button type="button" className={`${botonSecundario} py-1.5`} onClick={() => window.print()} disabled={!intento}>
              <Printer size={14} /> Imprimir
            </button>
            <button type="button" aria-label="Cerrar" onClick={onCerrar} className="rounded p-1 text-gray-500 hover:bg-gray-100">
              <X size={18} />
            </button>
          </span>
        </header>

        <div className="space-y-4 px-5 py-4">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          {!rev && !error && <p className="text-sm text-gray-500">Cargando el examen…</p>}
          {rev && !rev.intentos.length && <p className="text-sm text-gray-600">El aspirante todavía no inicia este examen.</p>}

          {rev && rev.intentos.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm print:hidden">
              <span className="text-gray-600">Intento:</span>
              {rev.intentos.map((x, k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setN(k)}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${k === n ? "border-indigo-600 bg-indigo-50 text-indigo-800" : "border-gray-200 text-gray-700 hover:bg-gray-50"}`}
                >
                  {x.reiniciadoEl ? `${k + 1} · reiniciado` : `${k + 1} · vigente`}
                </button>
              ))}
            </div>
          )}

          {intento && (
            <>
              {intento.reiniciadoEl && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Este intento lo reinició {intento.reiniciadoPor || "Posgrado"} el {fechaHora(intento.reiniciadoEl)}; no cuenta para su calificación.
                </p>
              )}
              <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-gray-50 px-4 py-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-gray-500">Tipo de examen</dt>
                  <dd className="text-gray-900">{intento.version ? `Tipo ${intento.version}` : "Preguntas al azar"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Inició</dt>
                  <dd className="text-gray-900">{fechaHora(intento.inicioEl)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Entregó</dt>
                  <dd className="text-gray-900">{intento.terminadoEl ? fechaHora(intento.terminadoEl) : intento.reiniciadoEl ? "No lo entregó (se reinició)" : "Aún presentando"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Calificación</dt>
                  <dd className={intento.calificacion10 === undefined ? "text-gray-500" : aprobado(intento) ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
                    {intento.calificacion10 === undefined ? "Sin calificar" : `${intento.calificacion10.toFixed(1)} de 10`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Puntos</dt>
                  <dd className="text-gray-900">{intento.puntos === undefined ? "—" : `${intento.puntos} de ${intento.puntosMax}`}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Preguntas</dt>
                  <dd className="text-gray-900">
                    Correctas: {items.length - errores} · Con error o sin contestar: {errores}
                    <span className="block text-xs text-gray-500">Incidentes durante el examen: {intento.incidentes.length}</span>
                  </dd>
                </div>
              </dl>

              <label className="flex items-center gap-2 text-sm text-gray-700 print:hidden">
                <input type="checkbox" checked={soloErrores} onChange={(e) => setSoloErrores(e.target.checked)} />
                Ver solo las preguntas con error o sin contestar
              </label>

              <ol className="space-y-4">
                {visibles.map(({ x, i }) => (
                  <PreguntaRevision key={`${n}-${x.id}`} x={x} numero={i + 1} />
                ))}
                {!visibles.length && <li className="text-sm text-gray-500">Contestó bien todas las preguntas.</li>}
              </ol>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PreguntaRevision({ x, numero }: { x: PreguntaRevisada; numero: number }) {
  const p = x.pregunta;
  const r = resultado(x);
  const borde = r.t === "Correcta" ? "border-emerald-200" : r.t === "Incorrecta" ? "border-red-200" : r.t === "Sin contestar" ? "border-gray-200" : "border-amber-200";
  return (
    <li className={`break-inside-avoid rounded-lg border ${borde} p-4`}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-gray-600">
        <span className="font-semibold text-gray-900">Pregunta {numero}</span>
        {p && (
          <span>
            {NOMBRE_TIPO[p.tipo]} · {NOMBRE_NIVEL[p.nivel]}
            {p.tema ? ` · ${p.tema}` : ""}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <Etiqueta tono={r.tono}>{r.t}</Etiqueta>
          <span className="tabular-nums text-gray-700">
            {formatoNumero(redondear(x.valor * x.obtenido))} de {formatoNumero(x.valor)} pts
          </span>
        </span>
      </div>
      {!p ? (
        <p className="text-sm text-gray-500">Esta pregunta ya no está en el banco.</p>
      ) : (
        <>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">Lo que contestó</p>
          <fieldset disabled className="pointer-events-none rounded-lg bg-gray-50/60 p-3">
            <ResponderPregunta p={p} item={x} orden={SIN_ORDEN} valor={x.respuesta} onCambio={() => undefined} />
          </fieldset>
          <p className="mb-1 mt-3 text-xs font-medium uppercase tracking-wide text-emerald-700">Respuesta correcta</p>
          <div className="rounded-lg bg-emerald-50/40 p-3">
            <Correcta x={x} />
          </div>
          {p.retroalimentacion && (
            <div className="mt-2 text-sm text-gray-600">
              <span className="font-medium">Retroalimentación: </span>
              <Contenido html={p.retroalimentacion} como="span" />
            </div>
          )}
        </>
      )}
    </li>
  );
}

/** La respuesta correcta con lo que le tocó a este aspirante (valores de las calculadas, parejas al azar). */
function Correcta({ x }: { x: PreguntaRevisada }) {
  const p = x.pregunta!;
  if (p.tipo === "calculada" || p.tipo === "calculadaSimple") {
    const ok = resultadoCalculada(p, x.valores);
    return (
      <p className="text-sm">
        Con sus valores ({Object.entries(x.valores ?? {}).map(([k, v]) => `${k} = ${formatoNumero(v)}`).join(", ") || "—"}) el resultado es{" "}
        <strong className="text-emerald-700">{ok === null ? "—" : formatoNumero(Number(ok.toFixed(p.decimales ?? 2)))}</strong>
        {p.tolerancia ? ` (tolerancia ${p.tolerancia}${p.toleranciaTipo === "absoluta" ? "" : " relativa"})` : ""}
      </p>
    );
  }
  if (esCalculada(p.tipo)) return <VistaRespuestas p={{ ...p, tipo: "opcion", opciones: (p.opciones ?? []).map((o) => ({ ...o, texto: sustituir(o.texto, x.valores, p.decimales ?? 2) })) }} />;
  if (p.tipo === "aleatoria") return <VistaRespuestas p={{ ...p, tipo: "relacionar", pares: x.pares ?? [] }} />;
  return <VistaRespuestas p={p} />;
}
