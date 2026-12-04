import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { createApiKey, updateApiKey } from './api-key.schemas.js';
import type { CreateApiKey, UpdateApiKey } from './api-key.schemas.js';
import { ApiKeysService } from './api-keys.service.js';

@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Get()
  list(@CurrentOrganization() organizationId: string) {
    return this.keys.list(organizationId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @UsePipes(new StandardSchemaValidationPipe())
  create(
    @CurrentOrganization() organizationId: string,
    @Body({ schema: createApiKey }) body: CreateApiKey,
  ) {
    return this.keys.create(organizationId, body);
  }

  @Patch(':id')
  @UsePipes(new StandardSchemaValidationPipe())
  update(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateApiKey }) body: UpdateApiKey,
  ) {
    return this.keys.update(organizationId, id, body);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  revoke(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.keys.revoke(organizationId, id);
  }

  @Post(':id/regenerate')
  @Header('Cache-Control', 'no-store')
  regenerate(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.keys.regenerate(organizationId, id);
  }
}
