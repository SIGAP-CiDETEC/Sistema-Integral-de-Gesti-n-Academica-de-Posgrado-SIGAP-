-- Evaluación docente: respuestas anónimas de los alumnos
CREATE TABLE "RespuestaEvaluacionDocente" (
    "id" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "cursoId" TEXT NOT NULL,
    "valores" JSONB NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RespuestaEvaluacionDocente_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RespuestaEvaluacionDocente_periodo_cursoId_idx" ON "RespuestaEvaluacionDocente"("periodo", "cursoId");
