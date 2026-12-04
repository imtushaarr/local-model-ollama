import {
  Controller,
  Get,
  Header,
  Query,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { dashboardQuery } from './dashboard.schemas.js';
import type { DashboardQuery } from './dashboard.schemas.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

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
