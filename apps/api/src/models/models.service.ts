import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Model } from '../database/entities/model.entity.js';
import { Provider } from '../database/entities/provider.entity.js';
import { isInstalled } from '../providers/installed.js';
import type { UpdateModel } from './model.schemas.js';

/** Given to an Ollama model when it is first selected. Editable afterwards. */
export const OLLAMA_DEFAULT_OPTIONS = {
  num_ctx: 8192,
  keep_alive: '5m',
  repeat_penalty: 1.1,
};

@Injectable()
export class ModelsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Every model of the organization, across its providers. */
  async list(organizationId: string) {
    const { manager } = this.dataSource;
    const [models, providers] = await Promise.all([
      manager.find(Model, {
        where: { organizationId },
        order: { name: 'ASC' },
      }),
      manager.findBy(Provider, { organizationId }),
    ]);
    const byId = new Map(providers.map((provider) => [provider.id, provider]));
    return models.map((model) => describe(model, byId.get(model.providerId)!));
  }

  async get(organizationId: string, id: string) {
    const { manager } = this.dataSource;
    const model = await findModel(manager, organizationId, id);
    return describe(model, await findProvider(manager, model));
  }

  async update(organizationId: string, id: string, changes: UpdateModel) {
    await this.dataSource.transaction(async (manager) => {
      const model = await findModel(manager, organizationId, id);
      const provider = await findProvider(manager, model);
      const isOllama = provider.type === 'ollama';
      if (changes.providerOptions && !isOllama) {
        throw new BadRequestException('Only Ollama models have these options');
      }
      if (changes.enabled && !model.enabled) {
        if (!isInstalled(model, provider)) {
          throw new ConflictException(
            'This model is no longer installed. Refresh the provider first.',
          );
        }
        if (isOllama && Object.keys(model.providerOptions).length === 0) {
          model.providerOptions = { ...OLLAMA_DEFAULT_OPTIONS };
        }
      }
      Object.assign(model, changes);
      await manager.save(model);
    });
    return this.get(organizationId, id);
  }
}

const describe = (model: Model, provider: Provider) =>
  Object.assign(model, {
    providerName: provider.name,
    providerType: provider.type,
    installed: isInstalled(model, provider),
  });

async function findModel(
  manager: EntityManager,
  organizationId: string,
  id: string,
) {
  const model = await manager.findOneBy(Model, { id, organizationId });
  if (!model) throw new NotFoundException('Model not found');
  return model;
}

function findProvider(manager: EntityManager, model: Model) {
  return manager.findOneByOrFail(Provider, {
    id: model.providerId,
    organizationId: model.organizationId,
  });
}
