import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module.js';
import { ModelsModule } from '../models/models.module.js';
import { OptimizationController } from './optimization.controller.js';
import { OptimizationService } from './optimization.service.js';

@Module({
  imports: [ApiKeysModule, ModelsModule],
  controllers: [OptimizationController],
  providers: [OptimizationService],
})
export class OptimizationModule {}
