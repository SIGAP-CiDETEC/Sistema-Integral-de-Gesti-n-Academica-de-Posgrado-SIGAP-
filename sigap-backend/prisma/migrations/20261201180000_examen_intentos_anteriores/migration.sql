-- Conserva los intentos reiniciados del examen en línea
ALTER TABLE "ExamenAspirante" ADD COLUMN "anteriores" JSONB NOT NULL DEFAULT '[]';
