import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { ExportService } from './export.service.js';

@Module({
  controllers: [DashboardController],
  providers: [DashboardService, ExportService],
})
export class DashboardModule {}
