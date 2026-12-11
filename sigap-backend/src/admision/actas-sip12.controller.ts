import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AuthGuard, Areas, type UsuarioSesion } from '../auth/auth.guard';
import { rutaAlmacen } from '../comun/almacen';
import { ActasSip12Service, CLAVE, PERIODO, type PasoSip12 } from './actas-sip12.service';

type Req_ = { usuario: UsuarioSesion };

/** Actas SIP-12 firmadas de los cursos propedéuticos (docente → Coordinador del programa). */
@Controller('actas-sip12')
@UseGuards(AuthGuard)
export class ActasSip12Controller {
  constructor(private readonly s: ActasSip12Service) {}

  private validar(periodo: string, clave?: string, paso?: string): PasoSip12 | undefined {
    if (!PERIODO.test(periodo)) throw new BadRequestException('Periodo inválido');
    if (clave !== undefined && !CLAVE.test(clave)) throw new BadRequestException('Grupo inválido');
    if (paso !== undefined && paso !== 'docente' && paso !== 'coordinador') throw new BadRequestException('Versión inválida');
    return paso as PasoSip12 | undefined;
  }

  @Get()
  @Areas('POSGRADO', 'SUBDIRECCION', 'COORDINADOR', 'PROFESORES')
  listar(@Query('periodo') periodo: string, @Req() r: Req_) {
    this.validar(String(periodo ?? ''));
    return this.s.listar(periodo, r.usuario);
  }

  @Post(':periodo/:clave/:paso')
  @HttpCode(200)
  @Areas('POSGRADO', 'COORDINADOR', 'PROFESORES')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  subir(@Param('periodo') periodo: string, @Param('clave') clave: string, @Param('paso') paso: string, @UploadedFile() archivo: Express.Multer.File | undefined, @Req() r: Req_) {
    return this.s.subir(periodo, clave, this.validar(periodo, clave, paso)!, archivo, r.usuario);
  }

  @Get(':periodo/:clave/:paso')
  @Areas('POSGRADO', 'SUBDIRECCION', 'COORDINADOR', 'PROFESORES')
  async descargar(@Param('periodo') periodo: string, @Param('clave') clave: string, @Param('paso') paso: string, @Req() r: Req_, @Res() res: Response) {
    const a = await this.s.archivo(periodo, clave, this.validar(periodo, clave, paso)!, r.usuario);
    res.setHeader('Content-Disposition', `inline; filename="${a.nombre}"`);
    res.sendFile(rutaAlmacen(a.ruta));
  }
}
