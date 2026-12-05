import {
  Controller,
  Get,
  Header,
  Query,
  Res,
  StandardSchemaValidationPipe,
  StreamableFile,
  UsePipes,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentOrganization } from '../common/current-organization.js';
import { dashboardQuery } from './dashboard.schemas.js';
import type { DashboardQuery } from './dashboard.schemas.js';
import { DashboardService } from './dashboard.service.js';
import { exportQuery, reportQuery } from './export.schemas.js';
import type { ExportQuery, ReportQuery } from './export.schemas.js';
import { ExportService } from './export.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly exports: ExportService,
  ) {}

  @Get('report')
  @Header('Cache-Control', 'no-store')
  @UsePipes(new StandardSchemaValidationPipe())
  report(
    @CurrentOrganization() organizationId: string,
    @Query({ schema: reportQuery }) query: ReportQuery,
  ) {
    return this.exports.report(organizationId, query);
  }

  @Get('export')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @UsePipes(new StandardSchemaValidationPipe())
  async export(
    @CurrentOrganization() organizationId: string,
    @Query({ schema: exportQuery }) query: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { csv, rows } = await this.exports.csv(organizationId, query);
    response.setHeader('X-Row-Count', rows);
    return new StreamableFile(Buffer.from(csv), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="exorai-${query.contents}-${query.from}-to-${query.to}.csv"`,
    });
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @UsePipes(new StandardSchemaValidationPipe())
  get(
    @CurrentOrganization() organizationId: string,
    @Query({ schema: dashboardQuery }) query: DashboardQuery,
  ) {
    return this.dashboard.get(organizationId, query);
  }
}
