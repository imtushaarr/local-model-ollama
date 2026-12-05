import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JsonRequestsGuard } from './common/json-requests.guard.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKeysModule } from './api-keys/api-keys.module.js';
import { AlertsModule } from './alerts/alerts.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { databaseOptions } from './database/database.options.js';
import { GatewayModule } from './gateway/gateway.module.js';
import { HealthModule } from './health/health.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { ModelsModule } from './models/models.module.js';
import { OptimizationModule } from './optimization/optimization.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { SingleInstance } from './common/single-instance.js';
import { validateEnvironment } from './config/production.js';
import { MonitoringModule } from './monitoring/monitoring.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        databaseOptions(config.getOrThrow<string>('DATABASE_URL')),
    }),
    AuthModule,
    HealthModule,
    DashboardModule,
    ProvidersModule,
    ModelsModule,
    CustomersModule,
    ApiKeysModule,
    GatewayModule,
    AlertsModule,
    OptimizationModule,
    SettingsModule,
    MonitoringModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JsonRequestsGuard },
    SingleInstance,
  ],
})
export class AppModule {}
