import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EvaluacionDocenteController, EvaluacionDocentePublicaController } from './evaluacion-docente.controller';
import { EvaluacionDocenteService } from './evaluacion-docente.service';

@Module({ imports: [AuthModule], controllers: [EvaluacionDocentePublicaController, EvaluacionDocenteController], providers: [EvaluacionDocenteService] })
export class EvaluacionDocenteModule {}
