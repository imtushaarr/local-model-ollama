import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { SignedInUser } from '../auth/signed-in-user.js';
import { CurrentOrganization } from '../common/current-organization.js';
import { Organization } from '../database/entities/organization.entity.js';
import { renameOrganization } from './settings.schemas.js';
import type { RenameOrganization } from './settings.schemas.js';

@Controller('settings')
export class SettingsController {
  constructor(
    @InjectRepository(Organization)
    private readonly organizations: Repository<Organization>,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(
    @CurrentUser() user: SignedInUser,
    @CurrentOrganization() organizationId: string,
  ) {
    const { name } = await this.organizations.findOneByOrFail({
      id: organizationId,
    });
    return { email: user.email, organization: { name } };
  }

  @Patch('organization')
  @UsePipes(new StandardSchemaValidationPipe())
  async rename(
    @CurrentOrganization() organizationId: string,
    @Body({ schema: renameOrganization }) { name }: RenameOrganization,
  ) {
    await this.organizations.update({ id: organizationId }, { name });
    return { name };
  }
}
