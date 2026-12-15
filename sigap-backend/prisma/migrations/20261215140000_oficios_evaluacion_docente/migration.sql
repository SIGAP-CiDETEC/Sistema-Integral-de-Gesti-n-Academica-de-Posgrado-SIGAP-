-- Evaluación docente: oficios firmados por la Subdirección Académica para cada docente
CREATE TABLE "OficioEvaluacionDocente" (
    "id" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "docente" TEXT NOT NULL,
    "nombreDocente" TEXT NOT NULL,
    "profesorId" TEXT,
    "archivo" TEXT NOT NULL,
    "ruta" TEXT NOT NULL,
    "subidoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subidoPor" TEXT NOT NULL,
    CONSTRAINT "OficioEvaluacionDocente_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OficioEvaluacionDocente_periodo_docente_key" ON "OficioEvaluacionDocente"("periodo", "docente");
CREATE INDEX "OficioEvaluacionDocente_profesorId_idx" ON "OficioEvaluacionDocente"("profesorId");
ALTER TABLE "OficioEvaluacionDocente" ADD CONSTRAINT "OficioEvaluacionDocente_profesorId_fkey" FOREIGN KEY ("profesorId") REFERENCES "Profesor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
