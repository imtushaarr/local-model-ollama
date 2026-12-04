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
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { createCustomer, updateCustomer } from './customer.schemas.js';
import type { CreateCustomer, UpdateCustomer } from './customer.schemas.js';
import { CustomersService } from './customers.service.js';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(@CurrentOrganization() organizationId: string) {
    return this.customers.list(organizationId);
  }

  @Post()
  @UsePipes(new StandardSchemaValidationPipe())
  create(
    @CurrentOrganization() organizationId: string,
    @Body({ schema: createCustomer }) body: CreateCustomer,
  ) {
    return this.customers.create(organizationId, body);
  }

  @Get(':id')
  get(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.get(organizationId, id);
  }

  @Patch(':id')
  @UsePipes(new StandardSchemaValidationPipe())
  update(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateCustomer }) body: UpdateCustomer,
  ) {
    return this.customers.update(organizationId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentOrganization() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.remove(organizationId, id);
  }
}
