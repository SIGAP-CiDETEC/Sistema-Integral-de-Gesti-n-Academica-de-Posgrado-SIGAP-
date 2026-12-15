"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { ArchivoServidor } from "@/components/ArchivoServidor";
import { PageHeader } from "@/components/PageHeader";
import { Aviso, Tarjeta } from "@/components/posgrado/ui";
import { MODO_API } from "@/lib/api";
import { misOficios, rutaOficio, type MiOficio } from "@/lib/evaluacion-docente/oficios";
import { nombrePeriodo } from "@/lib/evaluacion-docente/tipos";

/** El profesor ve los oficios firmados con los resultados de su evaluación docente, uno por semestre. */
export function MiEvaluacionDocente() {
  const [oficios, setOficios] = useState<MiOficio[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!MODO_API) return;
    misOficios()
      .then(setOficios)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <PageHeader titulo="Mi evaluación docente" subtitulo="Resultados de la encuesta que contestan los alumnos al final de cada semestre" />
      {!MODO_API ? (
        <Aviso tono="info" titulo="Disponible con el servidor">
          Aquí aparecen los oficios firmados por la Subdirección Académica.
        </Aviso>
      ) : error ? (
        <Aviso tono="error" titulo="No se pudieron cargar tus oficios">
          {error}
        </Aviso>
      ) : !oficios ? (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 size={15} className="animate-spin" /> Cargando…
        </p>
      ) : !oficios.length ? (
        <Aviso tono="info" titulo="Aún no tienes oficios">
          Cuando la Subdirección Académica suba el oficio firmado con los resultados de tu evaluación docente, aparecerá aquí.
        </Aviso>
      ) : (
        <Tarjeta titulo="Oficios de resultados">
          <ul className="divide-y divide-gray-100">
            {oficios.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex items-center gap-2 text-sm text-gray-900">
                  <FileText size={16} className="text-primary" /> Semestre {o.periodo}
                  {nombrePeriodo(o.periodo) && <span className="text-gray-500">({nombrePeriodo(o.periodo)})</span>}
                  <span className="text-xs text-gray-400">· {new Date(o.subidoEn).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}</span>
                </span>
                <ArchivoServidor ruta={rutaOficio(o.id)} texto="Ver oficio" />
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </>
  );
}
