import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { updateModel } from './model.schemas.js';
import type { UpdateModel } from './model.schemas.js';
import { ModelsService } from './models.service.js';

@Controller('models')
export class ModelsController {
  constructor(private readonly models: ModelsService) {}

  @Get()
  list(@CurrentOrganization() organizationId: string) {
    return this.models.list(organizationId);
  }

  @Get(':id')
  get(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.models.get(organizationId, id);
  }

  @Patch(':id')
  @UsePipes(new StandardSchemaValidationPipe())
  update(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateModel }) body: UpdateModel,
  ) {
    return this.models.update(organizationId, id, body);
  }
}
