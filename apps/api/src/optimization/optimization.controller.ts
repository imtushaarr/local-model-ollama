import { Controller, Get } from '@nestjs/common';

@Controller('optimization')
export class OptimizationController {
  // Placeholder response until the database schema exists.
  @Get()
  get() {
    return { recommendations: [] };
  }
}
