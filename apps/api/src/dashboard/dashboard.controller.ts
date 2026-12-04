import { Controller, Get } from '@nestjs/common';

@Controller('dashboard')
export class DashboardController {
  // Placeholder response until the database schema exists.
  @Get()
  get() {
    return {
      totalSpendUsd: 0,
      totalRequests: 0,
      topProvider: null,
      monthForecastUsd: 0,
      dailySpend: [],
      usageByModel: [],
    };
  }
}
