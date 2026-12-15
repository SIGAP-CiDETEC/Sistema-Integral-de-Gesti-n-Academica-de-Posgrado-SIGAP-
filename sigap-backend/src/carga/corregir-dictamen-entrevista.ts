/**
 * Corrige a los aspirantes con el acta MTC-EC firmada ya validada por Posgrado que se quedaron sin pasar a la
 * evaluación (no les aparecía la elección de cursos propedéuticos o examen). Les pasaba a quienes se registraron en
 * línea: su postulación estaba en ENVIADA y la validación solo avanzaba a quienes estaban en VALIDADA o
 * ENTREVISTA_PROGRAMADA.
 *
 *   npm run corregir-dictamen-entrevista            Muestra a quién corregiría (no cambia nada)
 *   npm run corregir-dictamen-entrevista -- --aplicar
 *
 * Aceptado o con reservas → EN_EVALUACION (pasa a la evaluación); rechazado → RECHAZADA (proceso concluido).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { EstadoPostulacion, PrismaClient } from '../generated/prisma/client';

// Igual que en admision.service.ts
const ANTES_DEL_DICTAMEN: EstadoPostulacion[] = ['BORRADOR', 'REGISTRO_INCOMPLETO', 'ENVIADA', 'EN_REVISION', 'OBSERVADA', 'VALIDADA', 'ENTREVISTA_PROGRAMADA'];

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? '' }) });
  const ps = await prisma.postulacion.findMany({
    where: { estado: { in: ANTES_DEL_DICTAMEN }, entrevista: { acta: { firmadaValidadaEn: { not: null } } } },
    include: { aspirante: true, entrevista: { include: { acta: true } } },
    orderBy: { folio: 'asc' },
  });
  if (!ps.length) console.log('No hay aspirantes por corregir: todos los que tienen el acta validada ya pasaron a la evaluación.');
  for (const p of ps) {
    const rechazado = p.entrevista?.acta?.resolucion === 'RECHAZADO';
    const nuevo = rechazado ? 'RECHAZADA' : 'EN_EVALUACION';
    const nombre = [p.aspirante.nombres, p.aspirante.apellidoPaterno, p.aspirante.apellidoMaterno].filter(Boolean).join(' ');
    console.log(`${p.folio} · ${nombre}: ${p.estado} → ${nuevo}${rechazado ? ' (dictamen: rechazado)' : ' (pasa a la evaluación)'}`);
    if (!aplicar) continue;
    await prisma.$transaction([
      prisma.postulacion.update({ where: { id: p.id }, data: { estado: nuevo } }),
      prisma.eventoBitacora.create({
        data: { entidad: 'Postulacion', entidadId: p.folio, actor: 'Administración del sistema', accion: rechazado ? 'Se aplicó el dictamen de la entrevista (rechazado): el proceso queda concluido' : 'Se aplicó el dictamen de la entrevista validado: pasa a evaluación' },
      }),
    ]);
  }
  if (ps.length) console.log(aplicar ? `\nListo: ${ps.length} corregido(s).` : `\n${ps.length} por corregir. Para aplicarlo: npm run corregir-dictamen-entrevista -- --aplicar`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
