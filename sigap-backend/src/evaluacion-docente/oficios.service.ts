import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/auth.guard';
import { existeArchivo, guardarArchivo } from '../comun/almacen';
import { PrismaService } from '../prisma/prisma.service';
import type { ConfigED } from './reglas';

const GRADOS = new Set(['dr', 'dra', 'mtro', 'mtra', 'ing', 'lic', 'm', 'en', 'c', 'mc', 'msc', 'phd']);
/** "DR. ELÍAS JESÚS VENTURA MOLINA" y "Elías Jesús Ventura Molina" → mismas palabras, sin grado ni acentos. */
const palabras = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-zñ ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !GRADOS.has(w));

/** Mismo nombre (sin importar orden) o uno contiene al otro con al menos 3 palabras en común. */
export function mismoNombre(a: string, b: string) {
  const x = palabras(a);
  const y = new Set(palabras(b));
  if (!x.length || !y.size) return false;
  const comunes = x.filter((w) => y.has(w)).length;
  return (comunes === x.length && comunes === y.size) || (comunes >= 3 && (comunes === x.length || comunes === y.size));
}

/**
 * Oficios de la evaluación docente firmados por la Subdirección Académica: se suben por docente y periodo y se le
 * muestran al docente en su sesión de profesor (vinculado por nombre a su cuenta, o eligiendo la cuenta a mano).
 */
@Injectable()
export class OficiosEvaluacionService {
  constructor(private readonly prisma: PrismaService) {}

  private async docentesDe(periodo: string) {
    const c = (await this.prisma.almacen.findUnique({ where: { clave: 'evaluacion-docente' } }))?.valor as ConfigED | undefined;
    const p = c?.periodos?.[periodo];
    if (!p) throw new NotFoundException('Ese periodo no tiene evaluación docente');
    const m = new Map<string, string>();
    for (const x of p.cursos.filter((k) => k.incluir)) m.set(x.claveDocente || x.docente, x.docente);
    return m;
  }

  private cuentas() {
    return this.prisma.profesor.findMany({ where: { usuario: { isNot: null } }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } });
  }

  /** Docentes del periodo con su oficio (si ya se subió) y la cuenta de profesor a la que se le muestra. */
  async listar(periodo: string) {
    const [docentes, oficios, profesores] = await Promise.all([this.docentesDe(periodo), this.prisma.oficioEvaluacionDocente.findMany({ where: { periodo } }), this.cuentas()]);
    return {
      profesores,
      docentes: [...docentes.entries()].map(([clave, nombre]) => {
        const o = oficios.find((x) => x.docente === clave);
        const sugerido = profesores.find((p) => mismoNombre(nombre, p.nombre))?.id ?? null;
        return {
          clave,
          nombre,
          profesorId: o ? o.profesorId : sugerido,
          oficio: o ? { id: o.id, archivo: o.archivo, subidoEn: o.subidoEn.toISOString(), subidoPor: o.subidoPor } : null,
        };
      }),
    };
  }

  async subir(periodo: string, clave: string, profesorId: string | null, archivo: Express.Multer.File | undefined, u: UsuarioSesion) {
    if (!archivo) throw new BadRequestException('Adjunta el oficio firmado en PDF');
    if (archivo.mimetype !== 'application/pdf' || archivo.buffer.subarray(0, 5).toString() !== '%PDF-') throw new BadRequestException('El oficio debe ser un PDF');
    const nombre = (await this.docentesDe(periodo)).get(clave);
    if (!nombre) throw new BadRequestException('Ese docente no está en la evaluación de este periodo');
    if (profesorId && !(await this.prisma.profesor.findUnique({ where: { id: profesorId } }))) throw new BadRequestException('Esa cuenta de profesor no existe');
    const seguro = clave.replace(/[^\w-]+/g, '_').slice(0, 60);
    const ruta = guardarArchivo(`evaluacion-docente/${periodo}/${seguro}_${Date.now()}.pdf`, archivo.buffer);
    const datos = { nombreDocente: nombre, profesorId, archivo: archivo.originalname.slice(0, 200) || 'oficio.pdf', ruta, subidoEn: new Date(), subidoPor: u.nombre };
    await this.prisma.oficioEvaluacionDocente.upsert({ where: { periodo_docente: { periodo, docente: clave } }, create: { periodo, docente: clave, ...datos }, update: datos });
    await this.prisma.eventoBitacora.create({ data: { entidad: 'EvaluacionDocente', entidadId: periodo, accion: `Subió el oficio firmado de la evaluación docente ${periodo} de ${nombre}`, actor: u.nombre } });
    return this.listar(periodo);
  }

  /** Cambia la cuenta de profesor que ve el oficio (o lo deja sin mostrar con null). */
  async vincular(periodo: string, id: string, profesorId: string | null, u: UsuarioSesion) {
    const o = await this.prisma.oficioEvaluacionDocente.findFirst({ where: { id, periodo } });
    if (!o) throw new NotFoundException('Ese oficio no existe');
    if (profesorId && !(await this.prisma.profesor.findUnique({ where: { id: profesorId } }))) throw new BadRequestException('Esa cuenta de profesor no existe');
    await this.prisma.oficioEvaluacionDocente.update({ where: { id }, data: { profesorId } });
    await this.prisma.eventoBitacora.create({ data: { entidad: 'EvaluacionDocente', entidadId: periodo, accion: `Cambió la cuenta que ve el oficio de evaluación docente de ${o.nombreDocente}`, actor: u.nombre } });
    return this.listar(periodo);
  }

  async quitar(periodo: string, id: string, u: UsuarioSesion) {
    const o = await this.prisma.oficioEvaluacionDocente.findFirst({ where: { id, periodo } });
    if (!o) throw new NotFoundException('Ese oficio no existe');
    await this.prisma.oficioEvaluacionDocente.delete({ where: { id } });
    await this.prisma.eventoBitacora.create({ data: { entidad: 'EvaluacionDocente', entidadId: periodo, accion: `Quitó el oficio firmado de la evaluación docente ${periodo} de ${o.nombreDocente}`, actor: u.nombre } });
    return this.listar(periodo);
  }

  /** Oficios del profesor de la sesión. */
  async mios(u: UsuarioSesion) {
    if (!u.profesorId) return [];
    const os = await this.prisma.oficioEvaluacionDocente.findMany({ where: { profesorId: u.profesorId }, orderBy: { subidoEn: 'desc' } });
    return os.map((o) => ({ id: o.id, periodo: o.periodo, subidoEn: o.subidoEn.toISOString() }));
  }

  async archivo(id: string, u: UsuarioSesion) {
    const o = await this.prisma.oficioEvaluacionDocente.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Ese oficio no existe');
    if (u.area === 'PROFESORES' && (!u.profesorId || o.profesorId !== u.profesorId)) throw new ForbiddenException('Ese oficio no es tuyo');
    if (!existeArchivo(o.ruta)) throw new NotFoundException('No se encontró el archivo del oficio');
    const nombre = `Evaluacion_docente_${o.periodo}_${o.nombreDocente.normalize('NFD').replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '_')}.pdf`;
    return { ruta: o.ruta, nombre };
  }
}
