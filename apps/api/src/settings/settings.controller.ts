import { Controller, Get } from '@nestjs/common';

@Controller('settings')
export class SettingsController {
  // Placeholder response until the database schema exists.
  @Get()
  get() {
    return { profile: null, apiKeys: [] };
  }
}
