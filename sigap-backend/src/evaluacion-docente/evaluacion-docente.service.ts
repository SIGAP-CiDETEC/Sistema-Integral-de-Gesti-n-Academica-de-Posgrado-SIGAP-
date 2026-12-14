import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/auth.guard';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { cambioDePreguntas, type ConfigED, type PeriodoED, validarPeriodo, validarRespuesta } from './reglas';

const CLAVE = 'evaluacion-docente';

/**
 * Evaluación docente. Posgrado carga los cursos del preacta del semestre, ajusta el instrumento y abre la encuesta;
 * cualquiera con el enlace la contesta (como en Microsoft Forms) eligiendo programa y «Asignatura - Profesor».
 * Las respuestas son anónimas. Posgrado y Subdirección consultan los resultados y generan los oficios.
 */
@Injectable()
export class EvaluacionDocenteService {
  constructor(private readonly prisma: PrismaService) {}

  private async config(): Promise<ConfigED> {
    const v = (await this.prisma.almacen.findUnique({ where: { clave: CLAVE } }))?.valor as ConfigED | undefined;
    return v && typeof v === 'object' && v.periodos ? v : { actual: '', periodos: {} };
  }

  /** Lo que ve quien contesta: el periodo abierto, el instrumento y los cursos (sin cuántos alumnos tiene cada uno). */
  async publica() {
    const c = await this.config();
    const p = c.periodos[c.actual];
    if (!p?.abierta) return { abierta: false as const, periodo: p?.periodo ?? '', nombre: p?.nombre ?? '' };
    return {
      abierta: true as const,
      periodo: p.periodo,
      nombre: p.nombre,
      instrumento: p.instrumento,
      cursos: p.cursos.filter((x) => x.incluir).map((x) => ({ id: x.id, programa: x.programa, ua: x.ua, docente: x.docente })),
    };
  }

  async contestar(cursoId: string, valores: Record<string, unknown>) {
    const c = await this.config();
    const p = c.periodos[c.actual];
    if (!p?.abierta) throw new ConflictException('La evaluación docente está cerrada');
    if (!p.cursos.some((x) => x.id === cursoId && x.incluir)) throw new BadRequestException('Elige la asignatura y el profesor');
    const error = validarRespuesta(p.instrumento, valores);
    if (error) throw new BadRequestException(error);
    await this.prisma.respuestaEvaluacionDocente.create({ data: { periodo: p.periodo, cursoId, valores: valores as Prisma.InputJsonValue } });
    return { ok: true };
  }

  /** Configuración completa con cuántas respuestas tiene cada periodo. */
  async leer() {
    const c = await this.config();
    const cuentas = await this.prisma.respuestaEvaluacionDocente.groupBy({ by: ['periodo'], _count: { _all: true } });
    return { ...c, respuestas: Object.fromEntries(cuentas.map((x) => [x.periodo, x._count._all])) };
  }

  async guardar(periodo: string, valor: PeriodoED, actual: boolean, u: UsuarioSesion) {
    const error = validarPeriodo(valor, periodo);
    if (error) throw new BadRequestException(error);
    const c = await this.config();
    const previo = c.periodos[periodo];
    const n = await this.prisma.respuestaEvaluacionDocente.count({ where: { periodo } });
    if (previo && n > 0) {
      const cambio = cambioDePreguntas(previo.instrumento, valor.instrumento);
      if (cambio) throw new ConflictException(cambio);
      const ids = new Set(valor.cursos.map((x) => x.id));
      const conRespuestas = await this.prisma.respuestaEvaluacionDocente.findMany({ where: { periodo }, distinct: ['cursoId'], select: { cursoId: true } });
      if (conRespuestas.some((x) => !ids.has(x.cursoId))) throw new ConflictException('No se puede quitar una unidad de aprendizaje que ya tiene respuestas; desmárcala para que ya no aparezca en la encuesta');
    }
    const nuevo: ConfigED = { actual: actual || !c.actual ? periodo : c.actual, periodos: { ...c.periodos, [periodo]: valor } };
    // Solo un periodo abierto a la vez: el actual
    for (const [k, p] of Object.entries(nuevo.periodos)) if (k !== nuevo.actual && p.abierta) nuevo.periodos[k] = { ...p, abierta: false };
    await this.prisma.almacen.upsert({
      where: { clave: CLAVE },
      create: { clave: CLAVE, valor: nuevo as unknown as Prisma.InputJsonValue, actualizadoPor: u.nombre },
      update: { valor: nuevo as unknown as Prisma.InputJsonValue, actualizadoPor: u.nombre },
    });
    const cambioEstado = previo && previo.abierta !== valor.abierta ? (valor.abierta ? 'Abrió' : 'Cerró') : previo ? 'Actualizó' : 'Creó';
    await this.prisma.eventoBitacora.create({
      data: { entidad: 'EvaluacionDocente', entidadId: periodo, accion: `${cambioEstado} la evaluación docente ${periodo} (${valor.cursos.filter((x) => x.incluir).length} unidades de aprendizaje)`, actor: u.nombre },
    });
    return this.leer();
  }

  async respuestas(periodo: string) {
    const filas = await this.prisma.respuestaEvaluacionDocente.findMany({ where: { periodo }, orderBy: { creadoEn: 'asc' } });
    return filas.map((f) => ({ id: f.id, periodo: f.periodo, cursoId: f.cursoId, valores: f.valores, creadoEn: f.creadoEn.toISOString() }));
  }

  /** Para quitar respuestas de prueba o duplicadas. */
  async borrarRespuesta(periodo: string, id: string, u: UsuarioSesion) {
    const f = await this.prisma.respuestaEvaluacionDocente.findFirst({ where: { id, periodo } });
    if (!f) throw new NotFoundException('Esa respuesta no existe');
    await this.prisma.respuestaEvaluacionDocente.delete({ where: { id } });
    await this.prisma.eventoBitacora.create({
      data: { entidad: 'EvaluacionDocente', entidadId: periodo, accion: `Borró una respuesta de la evaluación docente ${periodo} (${f.cursoId})`, actor: u.nombre },
    });
    return { ok: true };
  }
}
