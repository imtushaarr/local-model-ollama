import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { ModelsService } from '../models/models.service.js';
import { Machine } from './machine.js';
import { OllamaClient } from './ollama.client.js';
import { OLLAMA_SUGGESTIONS } from './provider.catalog.js';
import { ProviderUnavailableError } from './provider.errors.js';
import { ProvidersService } from './providers.service.js';

/** Never fill the disk to the brim. */
const DISK_RESERVE_BYTES = 5e9;

interface Job {
  organizationId: string;
  providerId: string;
  baseUrl: string;
  name: string;
  status: 'queued' | 'downloading' | 'failed';
  totalBytes: number;
  completedBytes: number;
  error: string | null;
  abort: AbortController;
}

/**
 * Downloads models into Ollama one at a time, then selects them. The list lives
 * in memory: after a restart, ask again and Ollama resumes what it had.
 */
@Injectable()
export class DownloadsService implements OnModuleDestroy {
  private readonly logger = new Logger(DownloadsService.name);
  private jobs: Job[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly providers: ProvidersService,
    private readonly models: ModelsService,
    private readonly ollama: OllamaClient,
    private readonly machine: Machine,
  ) {}

  /** Suggested models, and the room there is for them. */
  async library(organizationId: string, providerId: string) {
    const provider = await this.requireOllama(organizationId, providerId);
    return {
      suggestions: OLLAMA_SUGGESTIONS,
      capacity: await this.machine.capacity(provider.baseUrl),
      reserveBytes: DISK_RESERVE_BYTES,
    };
  }

  async list(organizationId: string, providerId: string) {
    await this.providers.get(organizationId, providerId);
    return this.jobs.filter((job) => job.providerId === providerId).map(view);
  }

  async start(organizationId: string, providerId: string, name: string) {
    const { baseUrl } = await this.requireOllama(organizationId, providerId);
    const known = OLLAMA_SUGGESTIONS.find((model) => model.name === name);
    if (known) await this.requireSpace(baseUrl, known.sizeBytes);

    const existing = this.find(providerId, name);
    if (existing && existing.status !== 'failed') return view(existing);
    this.drop(existing);

    const job: Job = {
      organizationId,
      providerId,
      baseUrl,
      name,
      status: 'queued',
      totalBytes: 0,
      completedBytes: 0,
      error: null,
      abort: new AbortController(),
    };
    this.jobs.push(job);
    this.queue = this.queue.then(() => this.run(job));
    return view(job);
  }

  async cancel(organizationId: string, providerId: string, name: string) {
    await this.providers.get(organizationId, providerId);
    const job = this.find(providerId, name);
    if (!job) throw new NotFoundException('Download not found');
    this.drop(job);
  }

  /** Stops everything for a provider that has been removed. */
  forget(providerId: string) {
    this.jobs
      .filter((job) => job.providerId === providerId)
      .forEach((job) => this.drop(job));
  }

  async onModuleDestroy() {
    [...this.jobs].forEach((job) => this.drop(job));
    await this.queue;
  }

  private find(providerId: string, name: string) {
    return this.jobs.find(
      (job) => job.providerId === providerId && job.name === name,
    );
  }

  private drop(job: Job | undefined) {
    if (!job) return;
    job.abort.abort(new Error('Cancelled'));
    this.jobs = this.jobs.filter((other) => other !== job);
  }

  private async run(job: Job) {
    if (job.abort.signal.aborted) return;
    job.status = 'downloading';
    try {
      const capacity = await this.machine.capacity(job.baseUrl);
      // Sizes of unlisted models are only known once Ollama announces them.
      await this.ollama.pull(
        job.baseUrl,
        job.name,
        job.abort.signal,
        (progress) => {
          Object.assign(job, progress);
          const remaining = progress.totalBytes - progress.completedBytes;
          if (
            capacity &&
            remaining > capacity.freeDiskBytes - DISK_RESERVE_BYTES
          ) {
            throw new ProviderUnavailableError(
              spaceMessage(remaining, capacity.freeDiskBytes),
            );
          }
        },
      );
      if (job.abort.signal.aborted) return;
      await this.select(job);
      this.drop(job);
    } catch (error) {
      if (job.abort.signal.aborted) return;
      job.status = 'failed';
      if (error instanceof ProviderUnavailableError) {
        job.error = error.message;
      } else {
        this.logger.error(error);
        job.error = 'The download failed';
      }
    }
  }

  private async select({ organizationId, providerId, name }: Job) {
    const { models } = await this.providers.syncModels(
      organizationId,
      providerId,
    );
    const model = models.find((found) => found.name === name);
    if (!model) {
      throw new ProviderUnavailableError(
        'Downloaded, but Ollama does not list the model',
      );
    }
    await this.models.update(organizationId, model.id, { enabled: true });
  }

  private async requireOllama(organizationId: string, providerId: string) {
    const provider = await this.providers.get(organizationId, providerId);
    if (provider.type !== 'ollama' || !provider.baseUrl) {
      throw new BadRequestException('Only Ollama downloads models');
    }
    return { baseUrl: provider.baseUrl };
  }

  private async requireSpace(baseUrl: string, sizeBytes: number) {
    const capacity = await this.machine.capacity(baseUrl);
    if (capacity && sizeBytes > capacity.freeDiskBytes - DISK_RESERVE_BYTES) {
      throw new ConflictException(
        spaceMessage(sizeBytes, capacity.freeDiskBytes),
      );
    }
  }
}

const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;

const spaceMessage = (needed: number, free: number) =>
  `Not enough disk space: needs ${gigabytes(needed)}, ${gigabytes(free)} free, and ${gigabytes(DISK_RESERVE_BYTES)} is kept spare`;

const view = ({ name, status, totalBytes, completedBytes, error }: Job) => ({
  name,
  status,
  totalBytes,
  completedBytes,
  error,
});
