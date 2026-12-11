import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/auth.guard';
import { existeArchivo, guardarArchivo } from '../comun/almacen';
import { PrismaService } from '../prisma/prisma.service';

export type PasoSip12 = 'docente' | 'coordinador';
type Archivo = { originalname: string; buffer: Buffer; mimetype: string; size: number };
type Grupo = { materia: string; grupo: string; docente?: string };

/** Semestre de la convocatoria ("A-27") y grupo ("matematicas-1"). */
export const PERIODO = /^[AB]-\d{2}$/;
export const CLAVE = /^(matematicas|programacion)-[A-Za-z0-9]{1,10}$/;

/**
 * Actas SIP-12 de los cursos propedéuticos.
 * 1. El docente del grupo (o Posgrado en su nombre) sube el acta con la firma del docente.
 * 2. El Coordinador del programa (o Posgrado) sube la versión con la firma del Coordinador; con eso queda firmada.
 * Cada versión se puede reemplazar mientras no exista la siguiente. Posgrado, Subdirección y el Coordinador las ven
 * todas; el docente, solo las de sus grupos.
 */
@Injectable()
export class ActasSip12Service {
  constructor(private readonly prisma: PrismaService) {}

  /** Grupos del propedéutico según la configuración de la evaluación (Almacen «evaluacion»). */
  private async grupos(): Promise<Grupo[]> {
    const cfg = (await this.prisma.almacen.findUnique({ where: { clave: 'evaluacion' } }))?.valor as
      | { materias?: { id: string; grupos?: { id: string; docente?: string }[] }[] }
      | undefined;
    return (cfg?.materias ?? []).flatMap((m) => (m.grupos ?? []).map((g) => ({ materia: m.id, grupo: g.id, docente: g.docente })));
  }

  private grupoDe(grupos: Grupo[], clave: string) {
    const g = grupos.find((x) => `${x.materia}-${x.grupo}` === clave);
    if (!g) throw new NotFoundException('No existe ese grupo del propedéutico');
    return g;
  }

  /** El profesor solo trabaja con los grupos que imparte. */
  private async exigirDocente(u: UsuarioSesion, g: Grupo) {
    if (u.area !== 'PROFESORES') return;
    if (!u.profesorId || g.docente !== u.profesorId) throw new ForbiddenException('Solo el docente de este grupo puede trabajar con su acta');
  }

  async listar(periodo: string, u: UsuarioSesion) {
    const [filas, grupos] = await Promise.all([this.prisma.actaSip12.findMany({ where: { periodo } }), this.grupos()]);
    const ids = [...new Set(grupos.map((g) => g.docente).filter((x): x is string => !!x))];
    const profes = new Map((await this.prisma.profesor.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } })).map((p) => [p.id, p.nombre]));
    const propios = u.area === 'PROFESORES' ? new Set(grupos.filter((g) => g.docente === u.profesorId).map((g) => `${g.materia}-${g.grupo}`)) : null;
    return filas
      .filter((f) => !propios || propios.has(f.clave))
      .map((f) => {
        const g = grupos.find((x) => `${x.materia}-${x.grupo}` === f.clave);
        return {
          clave: f.clave,
          materia: f.materia,
          grupo: f.grupo,
          docenteNombre: g?.docente ? (profes.get(g.docente) ?? '') : '',
          docente: f.docenteSubidaEn ? { archivo: f.docenteArchivo, el: f.docenteSubidaEn.toISOString(), por: f.docenteSubidaPor } : undefined,
          coordinador: f.coordSubidaEn ? { archivo: f.coordArchivo, el: f.coordSubidaEn.toISOString(), por: f.coordSubidaPor } : undefined,
        };
      });
  }

  async subir(periodo: string, clave: string, paso: PasoSip12, archivo: Archivo | undefined, u: UsuarioSesion) {
    if (!archivo) throw new BadRequestException('Adjunta el acta firmada en PDF');
    if (archivo.mimetype !== 'application/pdf' || archivo.buffer.subarray(0, 5).toString() !== '%PDF-') throw new BadRequestException('El acta debe ser un PDF');
    if (paso === 'docente' && !['PROFESORES', 'POSGRADO'].includes(u.area)) throw new ForbiddenException('Esta versión la sube el docente o Posgrado');
    if (paso === 'coordinador' && !['COORDINADOR', 'POSGRADO'].includes(u.area)) throw new ForbiddenException('Esta versión la sube el Coordinador del programa o Posgrado');
    const g = this.grupoDe(await this.grupos(), clave);
    await this.exigirDocente(u, g);
    const actual = await this.prisma.actaSip12.findUnique({ where: { periodo_clave: { periodo, clave } } });
    if (paso === 'docente' && actual?.coordSubidaEn) throw new ConflictException('El acta ya tiene la firma del Coordinador; ya no se puede reemplazar');
    if (paso === 'coordinador' && !actual?.docenteSubidaEn) throw new ConflictException('Primero se debe subir el acta firmada por el docente');

    const nombre = archivo.originalname.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'SIP-12.pdf';
    const ruta = guardarArchivo(`actas-sip12/${periodo}/${clave}_${paso}_${Date.now()}.pdf`, archivo.buffer);
    const ahora = new Date();
    const datos =
      paso === 'docente'
        ? { docenteArchivo: nombre, docenteRuta: ruta, docenteSubidaEn: ahora, docenteSubidaPor: u.nombre }
        : { coordArchivo: nombre, coordRuta: ruta, coordSubidaEn: ahora, coordSubidaPor: u.nombre };
    await this.prisma.actaSip12.upsert({
      where: { periodo_clave: { periodo, clave } },
      create: { periodo, clave, materia: g.materia, grupo: g.grupo, ...datos },
      update: datos,
    });
    const reemplazo = paso === 'docente' ? !!actual?.docenteSubidaEn : !!actual?.coordSubidaEn;
    const quien = paso === 'docente' ? 'con la firma del docente' : 'con la firma del Coordinador del programa';
    await this.prisma.eventoBitacora.create({
      data: {
        entidad: 'ActaSip12',
        entidadId: `${periodo}/${clave}`,
        accion: `${reemplazo ? 'Reemplazó' : 'Subió'} el acta SIP-12 ${quien} (${clave}, ${periodo}): ${nombre}`,
        actor: u.nombre,
      },
    });
    return this.listar(periodo, u);
  }

  /** Ruta del PDF de una versión, validando permisos. */
  async archivo(periodo: string, clave: string, paso: PasoSip12, u: UsuarioSesion) {
    if (u.area === 'PROFESORES') await this.exigirDocente(u, this.grupoDe(await this.grupos(), clave));
    const f = await this.prisma.actaSip12.findUnique({ where: { periodo_clave: { periodo, clave } } });
    const ruta = paso === 'docente' ? f?.docenteRuta : f?.coordRuta;
    if (!ruta || !existeArchivo(ruta)) throw new NotFoundException('Esa versión del acta aún no se sube');
    return { ruta, nombre: `SIP-12_${clave}_${periodo}_${paso}.pdf` };
  }
}
