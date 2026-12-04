import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module.js';
import { AlertsController } from './alerts.controller.js';
import { AlertsService } from './alerts.service.js';

@Module({
  imports: [ApiKeysModule],
  controllers: [AlertsController],
  providers: [AlertsService],
})
export class AlertsModule {}
