"use client";

import { useState } from "react";
import { CheckCircle2, Download, FileSignature, Loader2, Mail, Paperclip, Upload } from "lucide-react";
import { ArchivoServidor } from "@/components/ArchivoServidor";
import { usePosgrado } from "@/components/posgrado/PosgradoProvider";
import { Etiqueta } from "@/components/posgrado/ui";
import { CLAVE_CURSO, TONO_SIP12, estadoSip12, nombreDocente, type ActaSip12, type GrupoSip12 } from "@/lib/actas-sip12";
import { rutaActaSip12, useActasSip12Servidor, type PasoSip12 } from "@/lib/actas-sip12-servidor";
import { notificar } from "@/lib/avisos-ui";
import { descargarSip12 } from "@/lib/pdf/sip12";
import { useConvocatoria } from "@/lib/convocatoria";
import { MODO_API } from "@/lib/api";
import { fechaCorta } from "@/lib/posgrado/datos";

/**
 * Quién ve la lista:
 * - docente: descarga el acta de su grupo (con las calificaciones), la firma y la sube.
 * - coordinador: descarga el acta que subió el docente, la firma y sube la versión con su firma.
 * - posgrado: ve todas y puede subir cualquiera de las dos versiones en nombre del docente o del Coordinador.
 * - consulta: solo ve en qué va cada acta y la descarga.
 */
export type ModoSip12 = "docente" | "coordinador" | "posgrado" | "consulta";
type Subir = (clave: string, paso: PasoSip12, archivo: File) => Promise<string | null>;

/**
 * Actas SIP-12 de los cursos propedéuticos. Con el servidor las versiones firmadas se guardan en /actas-sip12; en la
 * demostración, en el navegador. `grupos` vacío y `delServidor` = el Coordinador, que no ve aspirantes: se usan los grupos
 * que ya tienen acta del docente.
 */
export function ActasSip12({ grupos, modo, docente, delServidor }: { grupos: GrupoSip12[]; modo: ModoSip12; docente?: { nombre: string; correo: string }; delServidor?: boolean }) {
  const servidor = useActasSip12Servidor(MODO_API);
  const demo = usePosgradoOpcional();
  const lista = delServidor && MODO_API ? servidor.grupos : grupos;
  const actas = MODO_API ? servidor.actas : demo.actasSip12;

  if (MODO_API && !servidor.cargado) return <p className="text-sm text-gray-500">Cargando actas…</p>;
  if (MODO_API && servidor.error) return <p className="text-sm text-red-600">{servidor.error}</p>;
  if (!lista.length)
    return <p className="text-sm text-gray-500">{delServidor ? "Todavía ningún docente ha subido su acta firmada." : "No hay grupos del propedéutico."}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {lista.map((g) => (
        <FilaActa key={g.clave} g={g} acta={actas[g.clave]} modo={modo} docente={docente} subir={servidor.subir} soloServidor={!!delServidor} />
      ))}
    </ul>
  );
}

/** En la demostración las actas viven en PosgradoProvider; con el servidor no se usa. */
function usePosgradoOpcional() {
  const p = usePosgrado();
  return { actasSip12: p.actasSip12, subirSip12Docente: p.subirSip12Docente, subirSip12Coordinador: p.subirSip12Coordinador };
}

function FilaActa({
  g,
  acta,
  modo,
  docente,
  subir: subirServidor,
  soloServidor,
}: {
  g: GrupoSip12;
  acta?: ActaSip12;
  modo: ModoSip12;
  docente?: { nombre: string; correo: string };
  subir: Subir;
  soloServidor: boolean;
}) {
  const { subirSip12Docente, subirSip12Coordinador } = usePosgradoOpcional();
  const limiteMB = useConvocatoria().limiteMB;
  const [generando, setGenerando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const estado = estadoSip12(g, acta);
  const curso = `${g.nombreCurso} · grupo ${g.grupo}`;
  const capturadas = g.filas.filter((f) => f.calificacion !== undefined).length;

  // Qué versión puede subir cada quien. Con el servidor, cada versión se puede reemplazar mientras no exista la siguiente.
  const pasos: PasoSip12[] = MODO_API
    ? modo === "docente"
      ? g.completa && !acta?.coordinador ? ["docente"] : []
      : modo === "coordinador"
        ? acta?.docente ? ["coordinador"] : []
        : modo === "posgrado"
          ? [...(acta?.coordinador ? [] : (["docente"] as PasoSip12[])), ...(acta?.docente ? (["coordinador"] as PasoSip12[]) : [])]
          : []
    : modo === "docente"
      ? g.completa && !acta?.docente ? ["docente"] : []
      : modo === "coordinador" && acta?.docente && !acta.coordinador
        ? ["coordinador"]
        : [];

  const subir = async (paso: PasoSip12, file?: File) => {
    if (!file) return;
    setError("");
    if (file.type !== "application/pdf") return setError("Sube el acta escaneada en PDF.");
    if (file.size > limiteMB * 1024 * 1024) return setError(`El archivo excede ${limiteMB} MB.`);
    if (MODO_API) {
      setSubiendo(true);
      const e = await subirServidor(g.clave, paso, file);
      setSubiendo(false);
      if (e) return setError(e);
      notificar(paso === "docente" ? "Acta con la firma del docente recibida." : "Acta con la firma del Coordinador recibida: el acta quedó firmada.", "exito");
      return;
    }
    const ok = paso === "docente" ? subirSip12Docente(g.clave, curso, file.name, docente ?? { nombre: nombreDocente(g), correo: "" }) : subirSip12Coordinador(g.clave, curso, file.name);
    if (!ok) setError("El acta ya se había subido.");
  };
  const descargar = async () => {
    setGenerando(true);
    try {
      await descargarSip12(g);
    } finally {
      setGenerando(false);
    }
  };
  const etiquetaBoton = (paso: PasoSip12) => {
    const hay = paso === "docente" ? !!acta?.docente : !!acta?.coordinador;
    if (modo === "posgrado") return `${hay ? "Reemplazar" : "Subir"} acta ${paso === "docente" ? "del docente" : "del Coordinador"}`;
    if (modo === "coordinador") return hay ? "Reemplazar acta con mi firma" : "Subir acta con mi firma";
    return hay ? "Reemplazar acta firmada" : "Subir acta firmada";
  };

  return (
    <li className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between" data-sip12={g.clave}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-gray-900">{curso}</p>
          <Etiqueta tono={TONO_SIP12[estado]}>{estado}</Etiqueta>
        </div>
        <p className="text-xs text-gray-500">
          Clave {CLAVE_CURSO[g.materia]}
          {modo !== "docente" && ` · ${nombreDocente(g)}`}
          {!soloServidor && ` · ${g.filas.length} aspirante(s) · ${capturadas} calificación(es) capturada(s)`}
        </p>
        {acta?.docente && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-700">
            <Paperclip size={12} /> Firmada por el docente: {acta.docente.archivo} · {fechaCorta(acta.docente.el)}
            {MODO_API && acta.docente.por ? ` · subió ${acta.docente.por}` : ""}
          </p>
        )}
        {!MODO_API && modo === "docente" && acta?.docente?.correo && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700" data-correo-sip12>
            <Mail size={12} /> Te enviamos un correo de confirmación a {acta.docente.correo}.
          </p>
        )}
        {acta?.coordinador && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700">
            <CheckCircle2 size={12} /> Firmada por el Coordinador del programa: {acta.coordinador.archivo} · {fechaCorta(acta.coordinador.el)}
            {MODO_API && acta.coordinador.por ? ` · subió ${acta.coordinador.por}` : ""}
          </p>
        )}
        {modo === "docente" && !g.completa && <p className="mt-1 text-xs text-gray-500">Podrás descargar el acta cuando captures la calificación de todo el grupo.</p>}
        {modo === "coordinador" && !acta?.docente && <p className="mt-1 text-xs text-gray-500">Se habilita cuando el docente suba el acta firmada.</p>}
        {error && (
          <p role="alert" className="mt-1 text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {!soloServidor && (
          <button
            type="button"
            onClick={descargar}
            disabled={!g.filas.length || generando || (modo === "docente" && !g.completa)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50"
          >
            {generando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Descargar SIP-12 (PDF)
          </button>
        )}
        {MODO_API && acta?.docente && <ArchivoServidor ruta={rutaActaSip12(g.clave, "docente")} texto="Ver acta del docente" />}
        {MODO_API && acta?.coordinador && <ArchivoServidor ruta={rutaActaSip12(g.clave, "coordinador")} texto="Ver acta firmada" />}
        {pasos.map((paso) => (
          <label
            key={paso}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover ${subiendo ? "pointer-events-none opacity-60" : ""}`}
          >
            {subiendo ? <Loader2 size={14} className="animate-spin" /> : paso === "docente" ? <Upload size={14} /> : <FileSignature size={14} />}
            {etiquetaBoton(paso)}
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              aria-label={`${etiquetaBoton(paso)} de ${curso}`}
              onChange={(e) => {
                void subir(paso, e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        ))}
      </div>
    </li>
  );
}
