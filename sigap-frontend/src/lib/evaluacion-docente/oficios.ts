"use client";

import { api } from "../api";

export type OficioSubido = { id: string; archivo: string; subidoEn: string; subidoPor: string };
export type DocenteOficio = { clave: string; nombre: string; profesorId: string | null; oficio: OficioSubido | null };
export type ListaOficios = { profesores: { id: string; nombre: string }[]; docentes: DocenteOficio[] };
export type MiOficio = { id: string; periodo: string; subidoEn: string };

export const leerOficios = (periodo: string) => api<ListaOficios>(`/evaluacion-docente/${periodo}/oficios`);
export function subirOficio(periodo: string, docente: string, profesorId: string | null, archivo: File) {
  const f = new FormData();
  f.append("docente", docente);
  if (profesorId) f.append("profesorId", profesorId);
  f.append("archivo", archivo);
  return api<ListaOficios>(`/evaluacion-docente/${periodo}/oficios`, { formulario: f });
}
export const vincularOficio = (periodo: string, id: string, profesorId: string | null) =>
  api<ListaOficios>(`/evaluacion-docente/${periodo}/oficios/${id}/profesor`, { metodo: "PUT", cuerpo: { profesorId } });
export const quitarOficio = (periodo: string, id: string) => api<ListaOficios>(`/evaluacion-docente/${periodo}/oficios/${id}`, { metodo: "DELETE" });
export const misOficios = () => api<MiOficio[]>("/evaluacion-docente/mis-oficios");
export const rutaOficio = (id: string) => `/evaluacion-docente/oficios/${id}/archivo`;
