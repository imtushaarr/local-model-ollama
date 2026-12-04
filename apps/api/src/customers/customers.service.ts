import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import {
  FOREIGN_KEY_VIOLATION,
  isDatabaseError,
  UNIQUE_VIOLATION,
} from '../common/database-errors.js';
import { ApiKey } from '../database/entities/api-key.entity.js';
import { Customer } from '../database/entities/customer.entity.js';
import type { CreateCustomer, UpdateCustomer } from './customer.schemas.js';

@Injectable()
export class CustomersService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(organizationId: string) {
    const { manager } = this.dataSource;
    const [customers, keys] = await Promise.all([
      manager.find(Customer, {
        where: { organizationId },
        order: { name: 'ASC' },
      }),
      manager.findBy(ApiKey, { organizationId, revokedAt: IsNull() }),
    ]);
    return customers.map((customer) =>
      Object.assign(customer, {
        activeKeys: keys.filter((key) => key.customerId === customer.id).length,
      }),
    );
  }

  async get(organizationId: string, id: string) {
    const customer = await this.dataSource.manager.findOneBy(Customer, {
      id,
      organizationId,
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  create(organizationId: string, input: CreateCustomer) {
    const customers = this.dataSource.getRepository(Customer);
    return this.save(() =>
      customers.save(customers.create({ ...input, organizationId })),
    );
  }

  async update(organizationId: string, id: string, changes: UpdateCustomer) {
    const customer = await this.get(organizationId, id);
    Object.assign(customer, changes);
    return this.save(() => this.dataSource.manager.save(customer));
  }

  /** Removes the customer and its keys, unless it has usage history. */
  async remove(organizationId: string, id: string) {
    await this.get(organizationId, id);
    try {
      await this.dataSource.manager.delete(Customer, { id, organizationId });
    } catch (error) {
      if (isDatabaseError(error, FOREIGN_KEY_VIOLATION)) {
        throw new ConflictException(
          'This customer has usage history. Disable it instead.',
        );
      }
      throw error;
    }
  }

  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (isDatabaseError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException(
          'Another customer already uses that name or external ID',
        );
      }
      throw error;
    }
  }
}
