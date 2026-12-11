-- Área de Coordinador del programa y actas SIP-12 firmadas
ALTER TYPE "AreaPersonal" ADD VALUE IF NOT EXISTS 'COORDINADOR';

CREATE TABLE "ActaSip12" (
    "id" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "materia" TEXT NOT NULL,
    "grupo" TEXT NOT NULL,
    "docenteArchivo" TEXT,
    "docenteRuta" TEXT,
    "docenteSubidaEn" TIMESTAMP(3),
    "docenteSubidaPor" TEXT,
    "coordArchivo" TEXT,
    "coordRuta" TEXT,
    "coordSubidaEn" TIMESTAMP(3),
    "coordSubidaPor" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ActaSip12_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ActaSip12_periodo_clave_key" ON "ActaSip12"("periodo", "clave");
