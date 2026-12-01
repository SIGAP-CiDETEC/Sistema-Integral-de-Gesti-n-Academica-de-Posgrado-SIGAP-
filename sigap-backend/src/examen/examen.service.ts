import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AdmisionService } from '../admision/admision.service';
import { aFechaHora } from '../comun/fechas';
import type { UsuarioSesion } from '../auth/auth.guard';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AREAS_FRONT,
  NIVELES,
  PESOS_INICIALES,
  TIPOS_VALIDOS,
  aEnum,
  calificar,
  cantidadesReales,
  deEnum,
  areaDeTipo,
  examenDeVersion,
  generarExamen,
  paraAspirante,
  puntaje,
  type AreaFront,
  type ConfigExamen,
  type ItemServidor,
  type NivelExamen,
  type Pregunta,
  type Respuesta,
} from './calificar';

/** Calificación mínima por área para acreditar (igual que en el front: MINIMA_AREA). */
const MINIMA_AREA = 8;
/** Quién aparece como capturista cuando la calificación pasa sola del examen en línea a Calificaciones. */
const POR_EXAMEN = 'Examen en línea';
type CapturaArea = { calificacion: number; por: string; el: string; primeraEl?: string };
type EvaluacionProceso = {
  modalidad?: string;
  propedeutico?: { publicadoEl?: string };
  examen?: { publicadoEl?: string; areas?: Record<string, unknown> };
  segundaOportunidad?: { decision?: string; areas?: AreaFront[] };
  capturas?: { examen?: Record<string, CapturaArea>; [k: string]: unknown };
  [k: string]: unknown;
};
const nombreArea = (a: AreaFront) => (a === 'matematicas' ? 'Matemáticas' : 'Programación');

/** Áreas del examen de admisión que se pueden calificar todavía (igual que evaluacionEnCaptura del front). */
function areasExamenEnCaptura(ev: EvaluacionProceso): AreaFront[] | null {
  if (!ev.modalidad) return null;
  if (ev.modalidad === 'propedeutico' && !ev.propedeutico) return null;
  if (ev.modalidad === 'examen' && !ev.examen) return [...AREAS_FRONT];
  if (ev.segundaOportunidad?.decision === 'examen' && !ev.examen) return ev.segundaOportunidad.areas ?? [];
  if (ev.examen && !ev.examen.publicadoEl) return Object.keys(ev.examen.areas ?? {}) as AreaFront[];
  return null;
}

/** Resultado integrado cuando ya están todas las áreas (igual que integrarResultado del front). */
function integrarResultado(capturas: Record<string, CapturaArea>, areas: AreaFront[]) {
  if (!areas.length || !areas.every((a) => capturas[a])) return null;
  const vals = areas.map((a) => ({ a, v: capturas[a].calificacion }));
  return {
    calificacion: Math.round((vals.reduce((t, x) => t + x.v, 0) / vals.length) * 10) / 10,
    acreditado: vals.every((x) => x.v >= MINIMA_AREA),
    registradoEl: new Date().toISOString(),
    areas: Object.fromEntries(vals.map((x) => [x.a, { calificacion: x.v, acreditado: x.v >= MINIMA_AREA }])),
  };
}

const INCIDENTES = ['salio-ventana', 'salio-pantalla-completa', 'copiar', 'clic-derecho', 'captura', 'imprimir'];
/** Margen para respuestas que llegan justo al terminar el tiempo (red lenta). */
const GRACIA_MS = 60_000;
const MAX_PREGUNTA = 3 * 1024 * 1024;

const CONFIG_INICIAL: ConfigExamen = {
  titulo: 'Examen de admisión',
  pesos: PESOS_INICIALES,
  areas: {
    matematicas: { activa: true, inicio: '2026-12-15T09:00', fin: '2026-12-15T12:00', duracionMin: 90, cantidades: { recordar: 2, comprender: 6, aplicar: 6, analizar: 6 }, valor: 10 },
    programacion: { activa: true, inicio: '2026-12-15T13:00', fin: '2026-12-15T16:00', duracionMin: 90, cantidades: { recordar: 5, comprender: 3, aplicar: 2, analizar: 1 }, valor: 10 },
  },
  relacionarParcial: true,
  mostrarCalificacion: false,
  restricciones: { anticopia: true, pantallaCompleta: true, marcaAgua: true, ocultarAlSalir: true, unaPorPantalla: true },
};

/** "2026-12-15T09:00" (hora de la Ciudad de México, como la escribe Posgrado) → instante. */
function deLocal(s: string): Date {
  const [fecha, hora] = String(s).split('T');
  const d = aFechaHora(fecha, (hora ?? '00:00').slice(0, 5));
  if (Number.isNaN(d.getTime())) throw new ConflictException('El horario del examen no es válido; revisa la configuración');
  return d;
}

type Examen = Prisma.ExamenAspiranteGetPayload<{ include: { postulacion: { select: { folio: true } } } }>;

/**
 * Examen de admisión en línea con el servidor real.
 * - Posgrado y la Subdirección editan el banco; Posgrado configura (almacén "examen"), habilita y registra calificaciones.
 * - El aspirante solo recibe sus preguntas sin respuestas; el servidor fija el tiempo límite y califica.
 */
@Injectable()
export class ExamenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adm: AdmisionService,
  ) {}

  // ---------- Configuración ----------

  async config(): Promise<ConfigExamen> {
    const v = ((await this.prisma.almacen.findUnique({ where: { clave: 'examen' } }))?.valor ?? {}) as Partial<ConfigExamen>;
    return {
      ...CONFIG_INICIAL,
      ...v,
      pesos: { ...CONFIG_INICIAL.pesos, ...v.pesos },
      areas: {
        matematicas: { ...CONFIG_INICIAL.areas.matematicas, ...v.areas?.matematicas },
        programacion: { ...CONFIG_INICIAL.areas.programacion, ...v.areas?.programacion },
      },
      restricciones: { ...CONFIG_INICIAL.restricciones, ...v.restricciones },
    };
  }

  // ---------- Banco (Posgrado y Subdirección) ----------

  private async banco(): Promise<Pregunta[]> {
    return (await this.prisma.preguntaExamen.findMany({ orderBy: [{ area: 'asc' }, { tema: 'asc' }, { creadoEn: 'asc' }] })).map((x) => x.datos as unknown as Pregunta);
  }

  listarBanco() {
    return this.banco();
  }

  private validar(p: Pregunta): Pregunta {
    if (!p || typeof p !== 'object') throw new BadRequestException('Pregunta inválida');
    if (typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(p.id)) throw new BadRequestException('Identificador de pregunta inválido');
    if (!AREAS_FRONT.includes(p.area)) throw new BadRequestException('Área inválida');
    if (![...NIVELES, 'sin-nivel'].includes(p.nivel)) throw new BadRequestException('Nivel inválido');
    if (!TIPOS_VALIDOS.includes(p.tipo)) throw new BadRequestException('Tipo de pregunta inválido');
    if (typeof p.enunciado !== 'string' || !p.enunciado.trim()) throw new BadRequestException('La pregunta no tiene enunciado');
    if (typeof p.tema !== 'string') throw new BadRequestException('Tema inválido');
    if (JSON.stringify(p).length > MAX_PREGUNTA) throw new BadRequestException('La pregunta es demasiado grande (revisa sus imágenes)');
    return p;
  }

  private datosDe(p: Pregunta, u: UsuarioSesion) {
    const datos = { ...p, actualizadoEl: new Date().toISOString(), actualizadoPor: u.nombre };
    return { area: aEnum(p.area), nivel: p.nivel, tipo: p.tipo, tema: p.tema.slice(0, 300), activa: p.activa !== false, datos: datos as unknown as Prisma.InputJsonValue, actualizadoPor: u.nombre };
  }

  async guardarPregunta(id: string, p: Pregunta, u: UsuarioSesion) {
    if (p?.id !== id) throw new BadRequestException('El identificador no coincide');
    const v = this.validar(p);
    const d = this.datosDe(v, u);
    const r = await this.prisma.preguntaExamen.upsert({ where: { id }, create: { id, ...d }, update: d });
    return r.datos;
  }

  async eliminarPregunta(id: string) {
    await this.prisma.preguntaExamen.deleteMany({ where: { id } });
    return { ok: true };
  }

  async importar(area: AreaFront, preguntas: Pregunta[], reemplazar: boolean, u: UsuarioSesion) {
    if (!AREAS_FRONT.includes(area)) throw new BadRequestException('Área inválida');
    if (!Array.isArray(preguntas) || preguntas.length > 500) throw new BadRequestException('Envía de 1 a 500 preguntas');
    const validas = preguntas.map((p) => this.validar(p));
    if (validas.some((p) => p.area !== area)) throw new BadRequestException('Todas las preguntas deben ser del área elegida');
    await this.prisma.$transaction([
      ...(reemplazar ? [this.prisma.preguntaExamen.deleteMany({ where: { area: aEnum(area) } })] : []),
      ...validas.map((p) => {
        const d = this.datosDe(p, u);
        return this.prisma.preguntaExamen.upsert({ where: { id: p.id }, create: { id: p.id, ...d }, update: d });
      }),
    ]);
    return { importadas: validas.length };
  }

  // ---------- Aplicación (Posgrado) ----------

  private resumen(e: Examen) {
    return {
      aspirante: e.postulacion.folio,
      area: deEnum(e.area),
      habilitadoEl: e.habilitadoEn.toISOString(),
      habilitadoPor: e.habilitadoPor,
      version: e.version ?? undefined,
      inicioEl: e.inicioEn?.toISOString(),
      limiteEl: e.limiteEn?.toISOString(),
      terminadoEl: e.terminadoEn?.toISOString(),
      incidentes: e.incidentes,
      puntos: e.puntos ?? undefined,
      puntosMax: e.puntosMax ?? undefined,
      valorExamen: e.valorExamen ?? undefined,
      calificacion: e.calificacion ?? undefined,
      calificacion10: e.calificacion10 ?? undefined,
      registradoEl: e.registradoEn?.toISOString(),
      preguntas: ((e.preguntas ?? []) as unknown as ItemServidor[]).map((x) => ({ id: x.id, valor: x.valor })),
      reiniciados: Array.isArray(e.anteriores) ? e.anteriores.length : 0,
    };
  }

  async aplicacion() {
    await this.cerrarVencidos();
    await this.registrarPendientes();
    const lista = await this.prisma.examenAspirante.findMany({ include: { postulacion: { select: { folio: true } } }, orderBy: { habilitadoEn: 'asc' } });
    return lista.map((e) => this.resumen(e));
  }

  private async examenDe(folio: string, area: AreaFront) {
    if (!AREAS_FRONT.includes(area)) throw new BadRequestException('Área inválida');
    const p = await this.adm.postulacion(folio);
    const e = await this.prisma.examenAspirante.findUnique({ where: { postulacionId_area: { postulacionId: p.id, area: aEnum(area) } }, include: { postulacion: { select: { folio: true } } } });
    return { p, e };
  }

  async habilitar(folio: string, area: AreaFront, si: boolean, u: UsuarioSesion) {
    const { p, e } = await this.examenDe(folio, area);
    const nombreArea = area === 'matematicas' ? 'Matemáticas' : 'Programación';
    if (si) {
      if (!e) await this.prisma.examenAspirante.create({ data: { postulacionId: p.id, area: aEnum(area), habilitadoPor: u.nombre } });
      await this.adm.bitacora(folio, u.nombre, `Habilitó el examen en línea de ${nombreArea}`);
    } else if (e) {
      if (e.inicioEn) throw new ConflictException('El aspirante ya inició este examen; usa Reiniciar si hubo una falla');
      if (Array.isArray(e.anteriores) && e.anteriores.length) throw new ConflictException('Este examen tiene intentos guardados (se reinició); no se puede quitar');
      await this.prisma.examenAspirante.delete({ where: { id: e.id } });
      await this.adm.bitacora(folio, u.nombre, `Quitó el examen en línea de ${nombreArea}`);
    }
    return this.aplicacion();
  }

  /** Asigna (o quita) el tipo de examen de un aspirante en un área, antes de que lo inicie. */
  async asignarVersion(folio: string, area: AreaFront, version: string | null, u: UsuarioSesion) {
    const { e } = await this.examenDe(folio, area);
    if (!e) throw new NotFoundException('Primero habilita el examen de este aspirante');
    if (e.inicioEn) throw new ConflictException('El aspirante ya inició este examen; su tipo ya no se puede cambiar');
    if (version && !(await this.config()).versiones?.some((v) => v.id === version)) throw new BadRequestException('Ese tipo de examen no existe; genéralo y guarda la configuración');
    await this.prisma.examenAspirante.update({ where: { id: e.id }, data: { version: version || null } });
    await this.adm.bitacora(folio, u.nombre, `${version ? `Asignó el tipo ${version}` : 'Quitó el tipo'} del examen en línea de ${area === 'matematicas' ? 'Matemáticas' : 'Programación'}`);
    return this.aplicacion();
  }

  async reiniciar(folio: string, area: AreaFront, u: UsuarioSesion) {
    const { e } = await this.examenDe(folio, area);
    if (!e) throw new NotFoundException('Ese examen no está habilitado');
    if (e.registradoEn) await this.quitarCalificacion(folio, area, u);
    // El intento no se pierde: queda guardado con sus preguntas y respuestas para cualquier aclaración
    const anteriores = Array.isArray(e.anteriores) ? (e.anteriores as Prisma.JsonArray) : [];
    const respaldo = e.inicioEn
      ? [
          ...anteriores,
          {
            version: e.version,
            inicioEn: e.inicioEn.toISOString(),
            limiteEn: e.limiteEn?.toISOString() ?? null,
            terminadoEn: e.terminadoEn?.toISOString() ?? null,
            preguntas: e.preguntas,
            respuestas: e.respuestas,
            incidentes: e.incidentes,
            puntos: e.puntos,
            puntosMax: e.puntosMax,
            valorExamen: e.valorExamen,
            calificacion: e.calificacion,
            calificacion10: e.calificacion10,
            reiniciadoEn: new Date().toISOString(),
            reiniciadoPor: u.nombre,
          },
        ]
      : anteriores;
    await this.prisma.examenAspirante.update({
      where: { id: e.id },
      data: { anteriores: respaldo as unknown as Prisma.InputJsonValue, registradoEn: null, inicioEn: null, limiteEn: null, terminadoEn: null, preguntas: Prisma.DbNull, respuestas: {}, incidentes: [], puntos: null, puntosMax: null, valorExamen: null, calificacion: null, calificacion10: null },
    });
    await this.adm.bitacora(folio, u.nombre, `Reinició el examen en línea de ${area === 'matematicas' ? 'Matemáticas' : 'Programación'}`);
    return this.aplicacion();
  }

  /**
   * Al reiniciar un examen ya calificado: quita de Calificaciones la calificación que puso el examen en línea (y el
   * resultado integrado), siempre que Posgrado no lo haya publicado.
   */
  private async quitarCalificacion(folio: string, area: AreaFront, u: UsuarioSesion) {
    const p = await this.adm.postulacion(folio);
    const proc = (p.estadoProceso ?? {}) as Record<string, unknown>;
    const ev = (proc.evaluacion ?? {}) as EvaluacionProceso;
    if (ev.examen?.publicadoEl) throw new ConflictException('El resultado del examen ya se publicó; no se puede reiniciar');
    const examen = { ...(ev.capturas?.examen ?? {}) };
    if (examen[area]?.por !== POR_EXAMEN) return; // la capturó una persona: no se toca
    delete examen[area];
    const { examen: _resultado, ...resto } = ev;
    void _resultado;
    const evaluacion = { ...resto, capturas: { ...(ev.capturas ?? {}), examen } };
    await this.adm.actualizarProceso(folio, { evaluacion }, `Quitó de Calificaciones la calificación del examen en línea de ${nombreArea(area)} para reiniciarlo`, u);
  }

  /**
   * Examen que presentó un aspirante, para aclaraciones: cada pregunta con su respuesta correcta, lo que contestó y
   * los puntos que obtuvo. Incluye los intentos reiniciados (el más reciente al final).
   */
  async revision(folio: string, area: AreaFront) {
    await this.cerrarVencidos();
    const { p, e } = await this.examenDe(folio, area);
    if (!e) throw new NotFoundException('Ese examen no está habilitado');
    const c = await this.config();
    type Guardado = {
      version?: string | null; inicioEn?: string | null; limiteEn?: string | null; terminadoEn?: string | null;
      preguntas?: unknown; respuestas?: unknown; incidentes?: unknown; puntos?: number | null; puntosMax?: number | null;
      valorExamen?: number | null; calificacion?: number | null; calificacion10?: number | null; reiniciadoEn?: string; reiniciadoPor?: string;
    };
    const armar = (g: Guardado) => {
      const items = (g.preguntas ?? []) as ItemServidor[];
      const respuestas = (g.respuestas ?? {}) as Record<string, Respuesta>;
      return {
        version: g.version ?? undefined,
        inicioEl: g.inicioEn ?? undefined,
        limiteEl: g.limiteEn ?? undefined,
        terminadoEl: g.terminadoEn ?? undefined,
        reiniciadoEl: g.reiniciadoEn,
        reiniciadoPor: g.reiniciadoPor,
        puntos: g.puntos ?? undefined,
        puntosMax: g.puntosMax ?? undefined,
        valorExamen: g.valorExamen ?? undefined,
        calificacion: g.calificacion ?? undefined,
        calificacion10: g.calificacion10 ?? undefined,
        incidentes: Array.isArray(g.incidentes) ? g.incidentes : [],
        items: items.map((it) => ({
          id: it.id,
          valor: it.valor,
          valores: it.valores,
          pares: it.pares,
          derechas: it.derechas,
          pregunta: it.pregunta,
          respuesta: respuestas[it.id],
          obtenido: puntaje(it, respuestas[it.id], c.relacionarParcial),
        })),
      };
    };
    const anteriores = (Array.isArray(e.anteriores) ? e.anteriores : []) as Guardado[];
    const actual: Guardado | null = e.inicioEn
      ? { ...e, inicioEn: e.inicioEn.toISOString(), limiteEn: e.limiteEn?.toISOString(), terminadoEn: e.terminadoEn?.toISOString() }
      : null;
    const a = p.aspirante;
    return {
      aspirante: folio,
      nombre: [a.nombres, a.apellidoPaterno, a.apellidoMaterno].filter(Boolean).join(' '),
      area,
      intentos: [...anteriores, ...(actual ? [actual] : [])].map(armar),
    };
  }

  /**
   * Registra en Calificaciones la calificación (0 a 10) del examen de un área. El front arma la evaluación nueva
   * (como si la Jefatura capturara) y aquí se comprueba que solo cambie esa captura y, si ya están todas, el resultado.
   */
  async registrar(folio: string, area: AreaFront, nueva: Record<string, unknown>, accion: string, u: UsuarioSesion) {
    const { p, e } = await this.examenDe(folio, area);
    if (!e?.terminadoEn || e.calificacion10 === null) throw new ConflictException('El examen no se ha entregado');
    if (e.registradoEn) throw new ConflictException('La calificación ya se registró');
    if (!nueva || typeof nueva !== 'object') throw new BadRequestException('Evaluación inválida');
    // Igual que la ve el front (con grupos vacíos por omisión)
    const vieja = { grupos: {}, ...((((p.estadoProceso ?? {}) as Record<string, unknown>).evaluacion ?? {}) as Record<string, unknown>) } as Record<string, unknown>;
    const ordenado = (x: unknown): unknown =>
      Array.isArray(x) ? x.map(ordenado) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado((x as Record<string, unknown>)[k])])) : x;
    const igual = (x: unknown, y: unknown) => JSON.stringify(ordenado(x ?? null)) === JSON.stringify(ordenado(y ?? null));
    for (const k of new Set([...Object.keys(vieja), ...Object.keys(nueva)]))
      if (k !== 'capturas' && k !== 'examen' && !igual(vieja[k], nueva[k])) throw new BadRequestException(`No se puede cambiar «${k}» al registrar el examen`);
    type Cap = { calificacion: number };
    const capV = (vieja.capturas ?? {}) as Record<string, unknown>;
    const capN = (nueva.capturas ?? {}) as Record<string, unknown>;
    for (const k of new Set([...Object.keys(capV), ...Object.keys(capN)])) if (k !== 'examen' && !igual(capV[k], capN[k])) throw new BadRequestException('Solo se registra la calificación del examen');
    const exV = (capV.examen ?? {}) as Record<string, Cap>;
    const exN = (capN.examen ?? {}) as Record<string, Cap>;
    for (const k of new Set([...Object.keys(exV), ...Object.keys(exN)])) if (k !== area && !igual(exV[k], exN[k])) throw new BadRequestException('Solo se registra el área de este examen');
    if (exN[area]?.calificacion !== e.calificacion10) throw new BadRequestException('La calificación no coincide con la del examen');
    // Resultado integrado (si ya están todas las áreas): promedio y acreditación con mínimo 8 por área
    if (!igual(vieja.examen, nueva.examen)) {
      const r = nueva.examen as { calificacion?: number; acreditado?: boolean; areas?: Record<string, { calificacion: number; acreditado: boolean }> } | undefined;
      const areas = Object.keys(r?.areas ?? {});
      const vals = areas.map((a) => exN[a]?.calificacion);
      const ok =
        r && areas.length && vals.every((v) => typeof v === 'number') &&
        areas.every((a, i) => r.areas![a].calificacion === vals[i] && r.areas![a].acreditado === vals[i]! >= 8) &&
        r.calificacion === Math.round(((vals as number[]).reduce((t, v) => t + v, 0) / vals.length) * 10) / 10 &&
        r.acreditado === (vals as number[]).every((v) => v >= 8);
      if (!ok) throw new BadRequestException('El resultado integrado no corresponde a las calificaciones');
    }
    await this.adm.actualizarProceso(folio, { evaluacion: nueva }, accion, u);
    await this.prisma.examenAspirante.update({ where: { id: e.id }, data: { registradoEn: new Date() } });
    return this.aplicacion();
  }

  async marcarRegistrado(folio: string, area: AreaFront) {
    const { e } = await this.examenDe(folio, area);
    if (!e?.terminadoEn) throw new ConflictException('El examen no se ha entregado');
    await this.prisma.examenAspirante.update({ where: { id: e.id }, data: { registradoEn: new Date() } });
    return this.aplicacion();
  }

  // ---------- Calificación y cierre ----------

  private async terminar(e: { id: string; preguntas: Prisma.JsonValue; respuestas: Prisma.JsonValue; area: string; version?: string | null; terminadoEn: Date | null }, cuando = new Date()) {
    if (e.terminadoEn) return;
    const c = await this.config();
    const items = (e.preguntas ?? []) as unknown as ItemServidor[];
    // Vale lo que vale su tipo de examen (si tiene configuración propia) o lo del área
    const r = calificar(items, (e.respuestas ?? {}) as Record<string, Respuesta>, c.relacionarParcial, areaDeTipo(c, deEnum(e.area), e.version).valor);
    const hecho = await this.prisma.examenAspirante.updateMany({ where: { id: e.id, terminadoEn: null }, data: { terminadoEn: cuando, ...r } });
    if (hecho.count) await this.registrarAutomatico(e.id);
  }

  /**
   * Pasa sola la calificación del examen entregado a Calificaciones (como si la capturara Posgrado) y, si ya están
   * todas sus áreas, integra el resultado para que Posgrado lo publique. Si el aspirante ya no tiene examen por
   * calificar en esa área, el examen queda sin registrar para que Posgrado lo revise.
   */
  private async registrarAutomatico(id: string) {
    try {
      const e = await this.prisma.examenAspirante.findUnique({ where: { id }, include: { postulacion: { select: { id: true, folio: true, estadoProceso: true } } } });
      if (!e?.terminadoEn || e.registradoEn || e.calificacion10 === null) return;
      const area = deEnum(e.area);
      const proc = (e.postulacion.estadoProceso ?? {}) as Record<string, unknown>;
      const ev = { grupos: {}, ...((proc.evaluacion ?? {}) as EvaluacionProceso) } as EvaluacionProceso;
      const areas = areasExamenEnCaptura(ev);
      if (!areas?.includes(area)) return;
      // Solo uno lo registra aunque lleguen dos peticiones a la vez
      const tomado = await this.prisma.examenAspirante.updateMany({ where: { id, registradoEn: null }, data: { registradoEn: new Date() } });
      if (!tomado.count) return;
      const previas = ev.capturas?.examen ?? {};
      const ahora = new Date().toISOString();
      // Si alguien ya había capturado esa área a mano, se respeta su captura
      const delTipo = previas[area] ? previas : { ...previas, [area]: { calificacion: e.calificacion10, por: POR_EXAMEN, el: ahora, primeraEl: ahora } };
      const resultado = integrarResultado(delTipo, areas);
      const evaluacion = { ...ev, capturas: { ...(ev.capturas ?? {}), examen: delTipo }, ...(resultado ? { examen: resultado } : {}) };
      try {
        await this.prisma.postulacion.update({ where: { id: e.postulacion.id }, data: { estadoProceso: { ...proc, evaluacion } as Prisma.InputJsonValue } });
      } catch (err) {
        await this.prisma.examenAspirante.update({ where: { id }, data: { registradoEn: null } });
        throw err;
      }
      await this.adm.bitacora(
        e.postulacion.folio,
        'SIGAP (examen en línea)',
        `Se registró automáticamente la calificación del examen en línea de ${nombreArea(area)}: ${e.calificacion10.toFixed(1)} (${e.puntos} de ${e.puntosMax} puntos)${resultado ? '. Lista para que Posgrado la publique' : ''}`,
      );
    } catch (err) {
      console.error('No se pudo registrar automáticamente la calificación del examen', id, err);
    }
  }

  /** Exámenes entregados que aún no pasan a Calificaciones (p. ej. entregados antes de esta función). */
  private async registrarPendientes() {
    const pendientes = await this.prisma.examenAspirante.findMany({ where: { terminadoEn: { not: null }, registradoEn: null, calificacion10: { not: null } }, select: { id: true } });
    for (const x of pendientes) await this.registrarAutomatico(x.id);
  }

  /** Entrega los exámenes cuyo tiempo ya terminó (el aspirante cerró la página o se le acabó el tiempo). */
  private async cerrarVencidos() {
    const vencidos = await this.prisma.examenAspirante.findMany({ where: { terminadoEn: null, limiteEn: { lt: new Date(Date.now() - GRACIA_MS) } } });
    for (const e of vencidos) await this.terminar(e, e.limiteEn!);
  }

  // ---------- Portal del aspirante ----------

  private async postulacionDe(u: UsuarioSesion) {
    if (u.area !== 'ASPIRANTES') throw new ForbiddenException('Solo para aspirantes');
    const usuario = await this.prisma.usuario.findUnique({ where: { id: u.id } });
    const p = usuario?.aspiranteId
      ? await this.prisma.postulacion.findFirst({
          where: { aspiranteId: usuario.aspiranteId },
          orderBy: { creadoEn: 'desc' },
          select: { id: true, folio: true, aspirante: { select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true } }, convocatoria: { select: { clave: true } } },
        })
      : null;
    if (!p) throw new NotFoundException('Tu cuenta no tiene una solicitud de admisión');
    return p;
  }

  /** Lo que ve el aspirante: sus exámenes habilitados, horarios y, si está presentando, sus preguntas sin respuestas. */
  async portal(u: UsuarioSesion) {
    const p = await this.postulacionDe(u);
    await this.cerrarVencidos();
    const c = await this.config();
    const examenes = (await this.prisma.examenAspirante.findMany({ where: { postulacionId: p.id } })).filter((e) => c.areas[deEnum(e.area)]?.activa);
    const banco = (await this.banco()).filter((x) => x.activa);
    const areas = examenes.map((e) => deEnum(e.area));
    const preguntas: Record<string, unknown>[] = [];
    const intentos: Record<string, unknown> = {};
    for (const e of examenes) {
      if (!e.inicioEn) continue;
      const area = deEnum(e.area);
      const items = (e.preguntas ?? []) as unknown as ItemServidor[];
      const enCurso = !e.terminadoEn;
      const vistos = enCurso ? items.map(paraAspirante) : [];
      preguntas.push(...vistos.map((v) => v.pregunta));
      intentos[`${p.folio}|${area}`] = {
        aspirante: p.folio,
        area,
        version: e.version ?? undefined,
        preguntas: enCurso ? vistos.map((v) => v.item) : [],
        respuestas: enCurso ? e.respuestas : {},
        inicioEl: e.inicioEn.toISOString(),
        limiteEl: e.limiteEn?.toISOString(),
        terminadoEl: e.terminadoEn?.toISOString(),
        incidentes: [],
        ...(e.terminadoEn && c.mostrarCalificacion
          ? { puntos: e.puntos, puntosMax: e.puntosMax, valorExamen: e.valorExamen, calificacion: e.calificacion, calificacion10: e.calificacion10 }
          : {}),
      };
    }
    // Configuración visible: horarios y cantidad real de preguntas (sin las de otras áreas)
    const config = {
      ...c,
      areas: Object.fromEntries(
        AREAS_FRONT.map((a) => {
          const tipo = c.versiones?.find((v) => v.id === examenes.find((e) => deEnum(e.area) === a)?.version);
          // Con tipo asignado, la cantidad es la de su tipo
          const cantidades = tipo
            ? (Object.fromEntries(NIVELES.map((n) => [n, (tipo.areas[a] ?? []).filter((x) => banco.find((b) => b.id === x.id)?.nivel === n).length])) as Record<NivelExamen, number>)
            : cantidadesReales(c, a, banco);
          return [a, { ...areaDeTipo(c, a, tipo?.id), activa: c.areas[a].activa && areas.includes(a), cantidades }];
        }),
      ),
      // Sin los tipos ni su configuración (las parejas de "relacionar aleatoriamente" llevan respuestas)
      versiones: undefined,
      configTipos: undefined,
    };
    const versiones = Object.fromEntries(examenes.filter((e) => e.version).map((e) => [deEnum(e.area), e.version]));
    const a = p.aspirante;
    return {
      yo: p.folio,
      nombre: [a.nombres, a.apellidoPaterno, a.apellidoMaterno].filter(Boolean).join(' '),
      convocatoria: /^B/i.test(p.convocatoria.clave) ? 'B' : 'A',
      ahora: new Date().toISOString(),
      config,
      habilitados: areas.length ? { [p.folio]: { areas, el: '', por: '', versiones } } : {},
      intentos,
      banco: preguntas,
    };
  }

  private async miExamen(u: UsuarioSesion, area: AreaFront) {
    if (!AREAS_FRONT.includes(area)) throw new BadRequestException('Área inválida');
    const p = await this.postulacionDe(u);
    const e = await this.prisma.examenAspirante.findUnique({ where: { postulacionId_area: { postulacionId: p.id, area: aEnum(area) } } });
    if (!e) throw new ForbiddenException('No estás habilitado para presentar este examen');
    return { p, e };
  }

  async iniciar(u: UsuarioSesion, area: AreaFront) {
    const { p, e } = await this.miExamen(u, area);
    if (e.inicioEn) return this.portal(u);
    const c = await this.config();
    // Horario del área; duración del tipo asignado si tiene configuración propia
    const ca = areaDeTipo(c, area, e.version);
    if (!ca.activa) throw new ForbiddenException('Este examen no se presenta en línea');
    const ahora = new Date();
    if (ahora < deLocal(ca.inicio)) throw new ForbiddenException('El examen aún no abre');
    if (ahora > deLocal(ca.fin)) throw new ForbiddenException('El periodo para presentar el examen terminó');
    const otro = await this.prisma.examenAspirante.findFirst({ where: { postulacionId: p.id, inicioEn: { not: null }, terminadoEn: null, limiteEn: { gt: ahora } } });
    if (otro) throw new ConflictException(`Primero termina tu examen de ${otro.area === 'MATEMATICAS' ? 'Matemáticas' : 'Programación'}`);
    const banco = await this.banco();
    const tipo = e.version ? c.versiones?.find((v) => v.id === e.version) : undefined;
    // Con tipo asignado, sus preguntas fijas (aunque alguna se haya desactivado después); sin tipo, al azar
    const items = tipo ? examenDeVersion(c, area, tipo, banco) : generarExamen(c, area, banco.filter((x) => x.activa));
    if (!items.length) throw new ConflictException('El examen todavía no tiene preguntas. Avisa al Departamento de Posgrado.');
    const limite = new Date(Math.min(ahora.getTime() + ca.duracionMin * 60_000, deLocal(ca.fin).getTime()));
    // Solo uno gana si llegan dos clics a la vez
    const r = await this.prisma.examenAspirante.updateMany({
      where: { id: e.id, inicioEn: null },
      data: { inicioEn: ahora, limiteEn: limite, preguntas: items as unknown as Prisma.InputJsonValue, respuestas: {}, incidentes: [] },
    });
    if (r.count) await this.adm.bitacora(p.folio, u.nombre, `Inició el examen en línea de ${area === 'matematicas' ? 'Matemáticas' : 'Programación'} (${items.length} preguntas)`);
    return this.portal(u);
  }

  private enCurso(e: { inicioEn: Date | null; terminadoEn: Date | null; limiteEn: Date | null }) {
    if (!e.inicioEn) throw new ConflictException('No has iniciado este examen');
    if (e.terminadoEn) throw new ConflictException('Ya entregaste este examen');
    if (e.limiteEn && Date.now() > e.limiteEn.getTime() + GRACIA_MS) throw new ConflictException('Se terminó el tiempo del examen');
  }

  async responder(u: UsuarioSesion, area: AreaFront, respuestas: Record<string, unknown>) {
    const { e } = await this.miExamen(u, area);
    this.enCurso(e);
    if (!respuestas || typeof respuestas !== 'object' || JSON.stringify(respuestas).length > 100_000) throw new BadRequestException('Respuestas inválidas');
    const ids = new Set(((e.preguntas ?? []) as unknown as ItemServidor[]).map((x) => x.id));
    const limpias: Record<string, Respuesta> = {};
    for (const [k, v] of Object.entries(respuestas)) {
      if (!ids.has(k)) continue;
      const ok = v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every((x) => typeof x === 'string'));
      if (!ok) throw new BadRequestException('Respuesta inválida');
      if (typeof v === 'string' && v.length > 5000) throw new BadRequestException('Respuesta demasiado larga');
      limpias[k] = v === null ? undefined : (v as Respuesta);
    }
    const nuevas = { ...((e.respuestas ?? {}) as Record<string, Respuesta>), ...limpias };
    await this.prisma.examenAspirante.updateMany({ where: { id: e.id, terminadoEn: null }, data: { respuestas: nuevas as unknown as Prisma.InputJsonValue } });
    return { ok: true, guardadas: Object.keys(limpias).length };
  }

  async incidente(u: UsuarioSesion, area: AreaFront, tipo: string) {
    if (!INCIDENTES.includes(tipo)) throw new BadRequestException('Incidente inválido');
    const { e } = await this.miExamen(u, area);
    if (!e.inicioEn || e.terminadoEn) return { ok: true };
    const lista = [...((e.incidentes ?? []) as { tipo: string; el: string }[]), { tipo, el: new Date().toISOString() }].slice(-300);
    await this.prisma.examenAspirante.update({ where: { id: e.id }, data: { incidentes: lista } });
    return { ok: true };
  }

  async entregar(u: UsuarioSesion, area: AreaFront, respuestas?: Record<string, unknown>) {
    const { p, e } = await this.miExamen(u, area);
    if (e.terminadoEn) return this.portal(u);
    if (respuestas && Object.keys(respuestas).length) {
      try {
        await this.responder(u, area, respuestas);
      } catch {
        /* si el tiempo ya pasó, se califica con lo guardado */
      }
    }
    const actual = await this.prisma.examenAspirante.findUniqueOrThrow({ where: { id: e.id } });
    if (!actual.inicioEn) throw new ConflictException('No has iniciado este examen');
    const cuando = actual.limiteEn && Date.now() > actual.limiteEn.getTime() ? actual.limiteEn : new Date();
    await this.terminar(actual, cuando);
    await this.adm.bitacora(p.folio, u.nombre, `Entregó el examen en línea de ${area === 'matematicas' ? 'Matemáticas' : 'Programación'}`);
    return this.portal(u);
  }
}
