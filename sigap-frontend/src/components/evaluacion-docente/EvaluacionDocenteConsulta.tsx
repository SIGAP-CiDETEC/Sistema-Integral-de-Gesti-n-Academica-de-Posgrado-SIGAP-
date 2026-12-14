"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Aviso, Etiqueta } from "@/components/posgrado/ui";
import { SelectorPeriodo, useConfigED } from "./EvaluacionDocentePosgrado";
import { ResultadosEvaluacion } from "./Resultados";

/** Evaluación docente (Subdirección Académica): resultados y oficios; Posgrado es quien configura la encuesta. */
export function EvaluacionDocenteConsulta() {
  const { config, error } = useConfigED();
  const [elegido, setElegido] = useState("");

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

  const periodo = elegido || config.actual;
  const p = config.periodos[periodo];
  return (
    <>
      <PageHeader titulo="Evaluación docente" subtitulo="Resultados de la encuesta de los alumnos y oficios para los docentes" periodo={<SelectorPeriodo config={config} periodo={periodo} onChange={setElegido} />} />
      {!p ? (
        <Aviso tono="info" titulo="Aún no hay evaluación docente">
          El Departamento de Posgrado carga las unidades de aprendizaje del preacta y abre la encuesta.
        </Aviso>
      ) : (
        <>
          <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-gray-700">
            Semestre <b>{p.periodo}</b> · {p.nombre}
            {p.abierta ? <Etiqueta tono="bg-emerald-50 text-emerald-700">Encuesta abierta</Etiqueta> : <Etiqueta>Encuesta cerrada</Etiqueta>}
          </p>
          <ResultadosEvaluacion key={p.periodo} p={p} puedeBorrar={false} />
        </>
      )}
    </>
  );
}
