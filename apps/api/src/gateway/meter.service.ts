import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { spendingBySeries } from '../api-keys/spending.js';
import { ApiKey } from '../database/entities/api-key.entity.js';
import { UsageRecord } from '../database/entities/usage-record.entity.js';
import type { UsageStatus } from '../database/entities/usage-record.entity.js';
import type { Allowed } from './access.service.js';
import { affordableOutput, costOf, toDollars, toUnits } from './cost.js';
import type { Prices } from './cost.js';
import { GatewayError } from './gateway.error.js';
import { KeyedLock } from './keyed-lock.js';

const MINUTE = 60_000;
/** Held against a key's credit while a request with no length limit runs. */
const ASSUMED_OUTPUT_TOKENS = 4096;

export interface Outcome {
  status: UsageStatus;
  httpStatus: number;
  inputTokens: number;
  outputTokens: number;
  note?: string;
}

export interface Ticket {
  /** The most the answer may be, after what the credit left can buy. */
  maxTokens?: number;
  settle(outcome: Outcome): Promise<void>;
}

/**
 * Admits requests within a key's limits and records what they used. Limits and
 * credit held by running requests live in memory, so they are exact only while
 * a single API process serves the gateway.
 */
@Injectable()
export class MeterService {
  private readonly logger = new Logger(MeterService.name);
  private readonly lock = new KeyedLock();
  private readonly recent = new Map<string, number[]>();
  private readonly held = new Map<string, bigint>();

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Keys that replaced one another share their limits: they share a series. */
  admit(
    key: ApiKey,
    target: Allowed,
    requestId: string,
    inputTokens: number,
    wanted: number | undefined,
  ): Promise<Ticket> {
    const series = key.seriesId;
    const prices = pricesOf(target);
    return this.lock.run(series, async () => {
      const calls = this.checkRate(key);
      let maxTokens = wanted;
      let hold = 0n;
      if (key.creditLimitUsd !== null) {
        const spent = await spendingBySeries(
          this.dataSource.manager,
          key.organizationId,
          [series],
        );
        const left =
          toUnits(key.creditLimitUsd) -
          toUnits(spent.get(series) ?? '0') -
          (this.held.get(series) ?? 0n);
        const forOutput = left - costOf(prices, inputTokens, 0);
        const affordable = affordableOutput(prices, forOutput);
        if (left <= 0n || forOutput < 0n || affordable === 0) {
          throw new GatewayError(
            402,
            'insufficient_quota',
            'This key does not have enough credit left',
          );
        }
        if (affordable !== undefined) {
          maxTokens = Math.min(maxTokens ?? affordable, affordable);
        }
        hold = costOf(prices, inputTokens, maxTokens ?? ASSUMED_OUTPUT_TOKENS);
        this.held.set(series, (this.held.get(series) ?? 0n) + hold);
      }
      calls?.push(Date.now());

      const startedAt = new Date();
      return {
        maxTokens,
        settle: (outcome) =>
          this.lock.run(series, async () => {
            try {
              await this.record(
                key,
                target,
                requestId,
                startedAt,
                prices,
                outcome,
              );
            } catch (error) {
              this.logger.error(`Usage of request ${requestId} was not saved`);
              this.logger.error(error);
            } finally {
              this.release(series, hold);
            }
          }),
      };
    });
  }

  /** The key's requests in the last minute, to add this one to. */
  private checkRate({ seriesId, requestsPerMinute }: ApiKey) {
    if (!requestsPerMinute) return undefined;
    const now = Date.now();
    const calls = (this.recent.get(seriesId) ?? []).filter(
      (at) => now - at < MINUTE,
    );
    this.recent.set(seriesId, calls);
    if (calls.length >= requestsPerMinute) {
      const wait = Math.ceil((calls[0] + MINUTE - now) / 1000);
      throw new GatewayError(
        429,
        'rate_limit_exceeded',
        `This key allows ${requestsPerMinute} requests per minute`,
        wait,
      );
    }
    return calls;
  }

  private release(series: string, hold: bigint) {
    const rest = (this.held.get(series) ?? 0n) - hold;
    if (rest > 0n) this.held.set(series, rest);
    else this.held.delete(series);
  }

  private async record(
    key: ApiKey,
    { model, provider }: Allowed,
    requestId: string,
    startedAt: Date,
    prices: Prices,
    outcome: Outcome,
  ) {
    const { organizationId } = key;
    await this.dataSource.transaction(async (manager) => {
      await manager.insert(UsageRecord, {
        organizationId,
        providerId: provider.id,
        modelId: model.id,
        customerId: key.customerId,
        apiKeyId: key.id,
        modelName: model.name,
        source: 'gateway',
        status: outcome.status,
        httpStatus: outcome.httpStatus,
        errorMessage: outcome.note?.slice(0, 500) ?? null,
        latencyMs: Date.now() - startedAt.getTime(),
        requestId,
        occurredAt: startedAt,
        inputTokens: String(outcome.inputTokens),
        outputTokens: String(outcome.outputTokens),
        costUsd: toDollars(
          costOf(prices, outcome.inputTokens, outcome.outputTokens),
        ),
      });
      await manager.update(
        ApiKey,
        { id: key.id, organizationId },
        { lastUsedAt: startedAt },
      );
    });
  }
}

/** The key's own price for the model, or else the model's. */
const pricesOf = ({ model, grant }: Allowed): Prices => ({
  input: toUnits(
    grant.inputPricePerMillionUsd ?? model.inputPricePerMillionUsd,
  ),
  output: toUnits(
    grant.outputPricePerMillionUsd ?? model.outputPricePerMillionUsd,
  ),
});
