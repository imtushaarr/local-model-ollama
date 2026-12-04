import {
  Body,
  Controller,
  Delete,
  Get,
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
import { DownloadsService } from './downloads.service.js';
import { ProviderCatalog } from './provider.catalog.js';
import {
  createProvider,
  download,
  updateProvider,
} from './provider.schemas.js';
import type {
  CreateProvider,
  Download,
  UpdateProvider,
} from './provider.schemas.js';
import { ProvidersService } from './providers.service.js';

@Controller('providers')
export class ProvidersController {
  constructor(
    private readonly providers: ProvidersService,
    private readonly downloads: DownloadsService,
    private readonly catalog: ProviderCatalog,
  ) {}

  /** Which providers can be chosen when connecting. */
  @Get('catalog')
  listCatalog() {
    return this.catalog.list();
  }

  @Get()
  list(@CurrentOrganization() organizationId: string) {
    return this.providers.list(organizationId);
  }

  @Post()
  @UsePipes(new StandardSchemaValidationPipe())
  create(
    @CurrentOrganization() organizationId: string,
    @Body({ schema: createProvider }) body: CreateProvider,
  ) {
    return this.providers.create(organizationId, body);
  }

  @Patch(':id')
  @UsePipes(new StandardSchemaValidationPipe())
  update(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateProvider }) body: UpdateProvider,
  ) {
    return this.providers.update(organizationId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.providers.remove(organizationId, id);
    this.downloads.forget(id);
  }

  @Get(':id/library')
  library(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.downloads.library(organizationId, id);
  }

  @Get(':id/downloads')
  listDownloads(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.downloads.list(organizationId, id);
  }

  @Post(':id/downloads')
  @HttpCode(202)
  @UsePipes(new StandardSchemaValidationPipe())
  startDownload(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: download }) body: Download,
  ) {
    return this.downloads.start(organizationId, id, body.name);
  }

  /** Cancels a download, or dismisses a failed one. */
  @Delete(':id/downloads')
  @HttpCode(204)
  cancelDownload(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('name') name: string,
  ) {
    return this.downloads.cancel(organizationId, id, name);
  }

  @Post(':id/check')
  @HttpCode(200)
  check(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.providers.checkHealth(organizationId, id);
  }

  @Post(':id/sync')
  @HttpCode(200)
  sync(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.providers.syncModels(organizationId, id);
  }

  @Get(':id/models')
  models(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.providers.listModels(organizationId, id);
  }
}
