import { Module } from '@nestjs/common';
import { ProvidersModule } from '../providers/providers.module.js';
import { AccessService } from './access.service.js';
import { GatewayController } from './gateway.controller.js';
import { GatewayService } from './gateway.service.js';
import { MeterService } from './meter.service.js';

@Module({
  imports: [ProvidersModule],
  controllers: [GatewayController],
  providers: [GatewayService, AccessService, MeterService],
})
export class GatewayModule {}
