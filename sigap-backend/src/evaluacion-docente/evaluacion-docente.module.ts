import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EvaluacionDocenteController, EvaluacionDocentePublicaController } from './evaluacion-docente.controller';
import { EvaluacionDocenteService } from './evaluacion-docente.service';
import { OficiosEvaluacionService } from './oficios.service';

@Module({ imports: [AuthModule], controllers: [EvaluacionDocentePublicaController, EvaluacionDocenteController], providers: [EvaluacionDocenteService, OficiosEvaluacionService] })
export class EvaluacionDocenteModule {}
