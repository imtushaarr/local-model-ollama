import { Controller, Get } from '@nestjs/common';

@Controller('alerts')
export class AlertsController {
  // Placeholder response until the database schema exists.
  @Get()
  get() {
    return [];
  }
}
