"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { notificar } from "@/lib/avisos-ui";
import { generarPdfRegistro } from "@/lib/pdf/registro";
import type { Respuestas } from "@/lib/registro-form";

/**
 * Abre el cuestionario de entrevista colegiada de quien se registró en el formulario de SIGAP: el PDF se arma en el
 * momento con sus respuestas (no hay un archivo subido, como en los aspirantes de la carga inicial).
 */
export function CuestionarioEnLinea({ folio, texto = "Ver PDF", className }: { folio: string; texto?: string; className?: string }) {
  const [abriendo, setAbriendo] = useState(false);
  return (
    <button
      type="button"
      disabled={abriendo}
      onClick={async () => {
        setAbriendo(true);
        // Se abre la pestaña antes de esperar al servidor para que el navegador no la bloquee
        const ventana = window.open("", "_blank");
        try {
          const { respuestas } = await api<{ respuestas: Respuestas }>(`/aspirantes/${folio}/registro`);
          const blob = await (await fetch(await generarPdfRegistro(respuestas, folio))).blob();
          const url = URL.createObjectURL(blob);
          if (ventana) ventana.location.href = url;
          else window.location.href = url;
        } catch (e) {
          ventana?.close();
          notificar(e instanceof Error ? e.message : "No se pudo abrir el cuestionario");
        } finally {
          setAbriendo(false);
        }
      }}
      className={className ?? "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-60"}
    >
      {abriendo ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} {texto}
    </button>
  );
}
