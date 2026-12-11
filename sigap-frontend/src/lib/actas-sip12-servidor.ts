"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { SEMESTRE_ACTA, type ActaSip12, type GrupoSip12 } from "./actas-sip12";
import { AREAS_EVAL, type AreaEvalId } from "./posgrado/datos";

/** Versión del acta que se sube: con la firma del docente o con la del Coordinador del programa. */
export type PasoSip12 = "docente" | "coordinador";

type FilaServidor = {
  clave: string;
  materia: AreaEvalId;
  grupo: string;
  docenteNombre: string;
  docente?: { archivo: string; el: string; por: string };
  coordinador?: { archivo: string; el: string; por: string };
};

/** Ruta del PDF de una versión del acta en el servidor. */
export const rutaActaSip12 = (clave: string, paso: PasoSip12) => `/actas-sip12/${SEMESTRE_ACTA}/${encodeURIComponent(clave)}/${paso}`;

/** Actas SIP-12 firmadas guardadas en el servidor (del semestre de la convocatoria vigente). */
export function useActasSip12Servidor(activo: boolean) {
  const [filas, setFilas] = useState<FilaServidor[]>([]);
  const [cargado, setCargado] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(
    () =>
      api<FilaServidor[]>(`/actas-sip12?periodo=${encodeURIComponent(SEMESTRE_ACTA)}`).then(
        (d) => ({ filas: d, error: "" }),
        (e: unknown) => ({ filas: null, error: e instanceof Error ? e.message : "No se pudieron cargar las actas" }),
      ),
    [],
  );
  const aplicar = (r: { filas: FilaServidor[] | null; error: string }) => {
    if (r.filas) setFilas(r.filas);
    setError(r.error);
    setCargado(true);
  };
  const recargar = async () => aplicar(await cargar());

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void cargar().then((r) => vivo && aplicar(r));
    return () => {
      vivo = false;
    };
  }, [activo, cargar]);

  const actas: Record<string, ActaSip12> = Object.fromEntries(
    filas.map((f) => [f.clave, { ...(f.docente ? { docente: { ...f.docente, correo: "" } } : {}), ...(f.coordinador ? { coordinador: f.coordinador } : {}) }]),
  );

  /** Grupos con acta del docente, para quien no ve a los aspirantes (Coordinador del programa). */
  const grupos: GrupoSip12[] = filas.map((f) => ({
    clave: f.clave,
    materia: f.materia,
    nombreCurso: AREAS_EVAL.find((a) => a.id === f.materia)?.nombre ?? f.materia,
    grupo: f.grupo,
    docenteNombre: f.docenteNombre,
    filas: [],
    completa: true,
  }));

  /** Sube una versión firmada; devuelve el error o null. */
  const subir = async (clave: string, paso: PasoSip12, archivo: File): Promise<string | null> => {
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    try {
      setFilas(await api<FilaServidor[]>(rutaActaSip12(clave, paso), { formulario }));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "No se pudo subir el acta";
    }
  };

  return { actas, grupos, cargado, error, subir, recargar };
}
