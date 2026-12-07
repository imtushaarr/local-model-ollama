import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FOREIGN_KEY_CONSTRAINT,
  isPrismaError,
  RECORD_NOT_FOUND,
  UNIQUE_CONSTRAINT,
} from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCustomer, UpdateCustomer } from './customer.schemas.js';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string) {
    const customers = await this.prisma.customer.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { apiKeys: { where: { revokedAt: null } } } },
      },
    });
    return customers.map(({ _count, ...customer }) => ({
      ...customer,
      activeKeys: _count.apiKeys,
    }));
  }

  async get(organizationId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, organizationId },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  create(organizationId: string, input: CreateCustomer) {
    return this.write(() =>
      this.prisma.customer.create({ data: { ...input, organizationId } }),
    );
  }

  async update(organizationId: string, id: string, changes: UpdateCustomer) {
    const customer = await this.get(organizationId, id);
    // Nothing to change: leave updatedAt alone.
    if (Object.keys(changes).length === 0) return customer;
    return this.write(() =>
      this.prisma.customer.update({
        where: { id, organizationId },
        data: changes,
      }),
    );
  }

  /** Removes the customer and its keys, unless it has usage history. */
  async remove(organizationId: string, id: string) {
    await this.get(organizationId, id);
    try {
      // deleteMany: a customer already removed meanwhile is not an error.
      await this.prisma.customer.deleteMany({ where: { id, organizationId } });
    } catch (error) {
      if (isPrismaError(error, FOREIGN_KEY_CONSTRAINT)) {
        throw new ConflictException(
          'This customer has usage history. Disable it instead.',
        );
      }
      throw error;
    }
  }

  private async write<T>(query: () => Promise<T>) {
    try {
      return await query();
    } catch (error) {
      if (isPrismaError(error, UNIQUE_CONSTRAINT)) {
        throw new ConflictException(
          'Another customer already uses that name or external ID',
        );
      }
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException('Customer not found');
      }
      throw error;
    }
  }
}
