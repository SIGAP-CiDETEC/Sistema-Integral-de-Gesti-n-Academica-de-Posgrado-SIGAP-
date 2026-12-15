import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpException, HttpStatus, Ip, Param, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { rutaAlmacen } from '../comun/almacen';
import { Allow, IsBoolean, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard, Areas, type UsuarioSesion } from '../auth/auth.guard';
import { EvaluacionDocenteService } from './evaluacion-docente.service';
import { OficiosEvaluacionService } from './oficios.service';
import { PERIODO_ED, type PeriodoED } from './reglas';

class RespuestaDto {
  @IsString() @MaxLength(80) cursoId!: string;
  @IsObject() valores!: Record<string, unknown>;
}

class VincularDto {
  @IsOptional() @IsString() @MaxLength(40) profesorId?: string | null;
}

class PeriodoDto {
  @Allow() valor!: PeriodoED;
  @IsOptional() @IsBoolean() actual?: boolean;
}

// Freno simple por IP para el formulario público (una sala de cómputo comparte IP: el límite es holgado)
const envios = new Map<string, { n: number; desde: number }>();
const VENTANA = 60 * 60 * 1000;
const MAXIMO = 300;

/** Encuesta pública: no pide sesión, como el formulario de Microsoft Forms que reemplaza. */
@Controller('evaluacion-docente/publica')
export class EvaluacionDocentePublicaController {
  constructor(private readonly s: EvaluacionDocenteService) {}

  @Get()
  leer() {
    return this.s.publica();
  }

  @Post()
  @HttpCode(200)
  contestar(@Body() d: RespuestaDto, @Ip() ip: string) {
    const r = envios.get(ip);
    const x = r && Date.now() - r.desde < VENTANA ? r : { n: 0, desde: Date.now() };
    if (x.n >= MAXIMO) throw new HttpException('Demasiadas respuestas desde esta red; intenta más tarde', HttpStatus.TOO_MANY_REQUESTS);
    envios.set(ip, { ...x, n: x.n + 1 });
    if (JSON.stringify(d.valores).length > 20000) throw new BadRequestException('Respuesta demasiado grande');
    return this.s.contestar(d.cursoId, d.valores);
  }
}

@Controller('evaluacion-docente')
@UseGuards(AuthGuard)
export class EvaluacionDocenteController {
  constructor(
    private readonly s: EvaluacionDocenteService,
    private readonly oficios: OficiosEvaluacionService,
  ) {}

  // ---------- Oficios firmados ----------

  /** Los oficios del profesor de la sesión. */
  @Get('mis-oficios')
  @Areas('PROFESORES')
  misOficios(@Req() r: { usuario: UsuarioSesion }) {
    return this.oficios.mios(r.usuario);
  }

  @Get('oficios/:id/archivo')
  @Areas('POSGRADO', 'SUBDIRECCION', 'PROFESORES')
  async oficio(@Param('id') id: string, @Req() r: { usuario: UsuarioSesion }, @Res() res: Response) {
    const a = await this.oficios.archivo(String(id).slice(0, 40), r.usuario);
    res.setHeader('Content-Disposition', `inline; filename="${a.nombre}"`);
    res.sendFile(rutaAlmacen(a.ruta));
  }

  @Get(':periodo/oficios')
  @Areas('POSGRADO', 'SUBDIRECCION')
  listarOficios(@Param('periodo') periodo: string) {
    return this.oficios.listar(this.periodo(periodo));
  }

  /** multipart: archivo (PDF), docente (clave del docente en el preacta) y profesorId (cuenta que lo verá, opcional). */
  @Post(':periodo/oficios')
  @HttpCode(200)
  @Areas('POSGRADO', 'SUBDIRECCION')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  subirOficio(
    @Param('periodo') periodo: string,
    @Body() d: Record<string, unknown>,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @Req() r: { usuario: UsuarioSesion },
  ) {
    const docente = typeof d.docente === 'string' ? d.docente.slice(0, 200) : '';
    const profesorId = typeof d.profesorId === 'string' && d.profesorId ? d.profesorId.slice(0, 40) : null;
    if (!docente) throw new BadRequestException('Falta el docente');
    return this.oficios.subir(this.periodo(periodo), docente, profesorId, archivo, r.usuario);
  }

  @Put(':periodo/oficios/:id/profesor')
  @Areas('POSGRADO', 'SUBDIRECCION')
  vincular(@Param('periodo') periodo: string, @Param('id') id: string, @Body() d: VincularDto, @Req() r: { usuario: UsuarioSesion }) {
    return this.oficios.vincular(this.periodo(periodo), id, d.profesorId || null, r.usuario);
  }

  @Delete(':periodo/oficios/:id')
  @Areas('POSGRADO', 'SUBDIRECCION')
  quitarOficio(@Param('periodo') periodo: string, @Param('id') id: string, @Req() r: { usuario: UsuarioSesion }) {
    return this.oficios.quitar(this.periodo(periodo), id, r.usuario);
  }

  // ---------- Configuración y respuestas ----------

  private periodo(p: string) {
    if (!PERIODO_ED.test(p)) throw new BadRequestException('Periodo inválido (p. ej. B26)');
    return p;
  }

  @Get()
  @Areas('POSGRADO', 'SUBDIRECCION')
  leer() {
    return this.s.leer();
  }

  @Put(':periodo')
  @Areas('POSGRADO')
  guardar(@Param('periodo') periodo: string, @Body() d: PeriodoDto, @Req() r: { usuario: UsuarioSesion }) {
    return this.s.guardar(this.periodo(periodo), d.valor, d.actual ?? false, r.usuario);
  }

  @Get(':periodo/respuestas')
  @Areas('POSGRADO', 'SUBDIRECCION')
  respuestas(@Param('periodo') periodo: string) {
    return this.s.respuestas(this.periodo(periodo));
  }

  @Delete(':periodo/respuestas/:id')
  @Areas('POSGRADO')
  borrar(@Param('periodo') periodo: string, @Param('id') id: string, @Req() r: { usuario: UsuarioSesion }) {
    return this.s.borrarRespuesta(this.periodo(periodo), id, r.usuario);
  }
}
