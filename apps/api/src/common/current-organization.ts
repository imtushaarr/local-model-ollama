import { createParamDecorator, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { SignedInUser } from '../auth/signed-in-user.js';

/**
 * The organization a request acts for: that of the signed-in account. Every
 * query on tenant data must filter by it.
 */
export const CurrentOrganization = createParamDecorator(
  (_: unknown, context: ExecutionContext) => {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: SignedInUser | null }>();
    if (!user) throw new UnauthorizedException();
    return user.organizationId;
  },
);
