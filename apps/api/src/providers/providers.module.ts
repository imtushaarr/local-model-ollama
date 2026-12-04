import { Module } from '@nestjs/common';
import { CredentialCipher } from '../common/credential-cipher.js';
import { ModelsModule } from '../models/models.module.js';
import { DownloadsService } from './downloads.service.js';
import { Machine } from './machine.js';
import { OllamaClient } from './ollama.client.js';
import { OpenAiCompatibleClient } from './openai-compatible.client.js';
import { ProviderCatalog } from './provider.catalog.js';
import { ProvidersController } from './providers.controller.js';
import { ProvidersService } from './providers.service.js';

@Module({
  imports: [ModelsModule],
  controllers: [ProvidersController],
  exports: [ProvidersService, ProviderCatalog],
  providers: [
    ProvidersService,
    DownloadsService,
    OllamaClient,
    OpenAiCompatibleClient,
    ProviderCatalog,
    CredentialCipher,
    Machine,
  ],
})
export class ProvidersModule {}
