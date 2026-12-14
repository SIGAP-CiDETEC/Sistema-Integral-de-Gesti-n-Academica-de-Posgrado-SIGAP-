import type { Metadata } from "next";
import { EncuestaPublica } from "@/components/evaluacion-docente/EncuestaPublica";

export const metadata: Metadata = { title: "Evaluación docente · CIDETEC IPN" };

/** Encuesta pública de evaluación docente: se contesta con el enlace, sin iniciar sesión. */
export default function Page() {
  return <EncuestaPublica />;
}
