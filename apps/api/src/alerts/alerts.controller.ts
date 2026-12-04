import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { alertsQuery, createBudget, updateBudget } from './alert.schemas.js';
import type {
  AlertsQuery,
  CreateBudget,
  UpdateBudget,
} from './alert.schemas.js';
import { AlertsService } from './alerts.service.js';

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @UsePipes(new StandardSchemaValidationPipe())
  overview(
    @CurrentOrganization() organizationId: string,
    @Query({ schema: alertsQuery }) { timezone }: AlertsQuery,
  ) {
    return this.alerts.overview(organizationId, timezone);
  }

  @Post('budgets')
  @UsePipes(new StandardSchemaValidationPipe())
  create(
    @CurrentOrganization() organizationId: string,
    @Body({ schema: createBudget }) body: CreateBudget,
  ) {
    return this.alerts.create(organizationId, body);
  }

  @Patch('budgets/:id')
  @UsePipes(new StandardSchemaValidationPipe())
  update(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateBudget }) body: UpdateBudget,
  ) {
    return this.alerts.update(organizationId, id, body);
  }

  @Delete('budgets/:id')
  @HttpCode(204)
  remove(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.alerts.remove(organizationId, id);
  }
}
