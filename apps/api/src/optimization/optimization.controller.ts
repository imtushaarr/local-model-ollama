import { Controller, Get, Header } from '@nestjs/common';
import { CurrentOrganization } from '../common/current-organization.js';
import { OptimizationService } from './optimization.service.js';

@Controller('optimization')
export class OptimizationController {
  constructor(private readonly optimization: OptimizationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@CurrentOrganization() organizationId: string) {
    return this.optimization.get(organizationId);
  }
}
