import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ActasSip12Controller } from './actas-sip12.controller';
import { ActasSip12Service } from './actas-sip12.service';
import { AdmisionController } from './admision.controller';
import { AdmisionService } from './admision.service';
import { AlmacenController, AlmacenPublicoController } from './almacen.controller';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';
import { AccesosAspirantesController, RegistroController } from './registro.controller';
import { RegistroService } from './registro.service';
import { NotificacionesController } from './notificaciones.controller';
import { SeminarioController } from './seminario.controller';
import { SeminarioService } from './seminario.service';

@Module({ imports: [AuthModule], controllers: [AdmisionController, AlmacenPublicoController, AlmacenController, PortalController, RegistroController, AccesosAspirantesController, SeminarioController, NotificacionesController, ActasSip12Controller], providers: [AdmisionService, PortalService, RegistroService, SeminarioService, ActasSip12Service], exports: [AdmisionService] })
export class AdmisionModule {}
