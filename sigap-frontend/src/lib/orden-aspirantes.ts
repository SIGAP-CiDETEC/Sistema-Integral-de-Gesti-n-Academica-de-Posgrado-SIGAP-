import type { AspiranteP } from "./posgrado/datos";

/** Cómo se ordenan las listas y reportes de aspirantes. */
export type OrdenAspirantes = "apellido" | "nombre" | "registro" | "id";
export const ORDENES: { id: OrdenAspirantes; t: string }[] = [
  { id: "apellido", t: "Apellido paterno (A-Z)" },
  { id: "nombre", t: "Nombre (A-Z)" },
  { id: "registro", t: "Fecha de registro" },
  { id: "id", t: "ID temporal" },
];

const col = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Apellidos y nombre por separado; si el servidor no los manda (demostración), se toman del nombre completo. */
export function partesNombre(a: Pick<AspiranteP, "nombre" | "nombres" | "apellidoPaterno" | "apellidoMaterno">) {
  if (a.nombres || a.apellidoPaterno) return { nombres: a.nombres ?? "", paterno: a.apellidoPaterno ?? "", materno: a.apellidoMaterno ?? "" };
  // "Nombre(s) Paterno Materno": los dos últimos son los apellidos (si hay al menos tres palabras)
  const p = a.nombre.trim().split(/\s+/);
  return p.length >= 3 ? { nombres: p.slice(0, -2).join(" "), paterno: p[p.length - 2], materno: p[p.length - 1] } : { nombres: a.nombre, paterno: "", materno: "" };
}

const claveApellido = (a: AspiranteP) => {
  const n = partesNombre(a);
  return `${n.paterno} ${n.materno} ${n.nombres}`.trim();
};

/** Compara dos aspirantes según el orden elegido (por omisión, alfabético por apellido paterno). */
export function compararAspirantes(orden: OrdenAspirantes = "apellido") {
  return (x: AspiranteP, y: AspiranteP) =>
    orden === "nombre"
      ? col.compare(x.nombre, y.nombre)
      : orden === "registro"
        ? x.registradoEl.localeCompare(y.registradoEl)
        : orden === "id"
          ? col.compare(x.id, y.id)
          : col.compare(claveApellido(x), claveApellido(y)) || col.compare(x.nombre, y.nombre);
}

/** Orden alfabético por nombre completo (para los reportes que muestran el nombre en una sola columna). */
export const porNombre = (x: { nombre: string }, y: { nombre: string }) => col.compare(x.nombre, y.nombre);
