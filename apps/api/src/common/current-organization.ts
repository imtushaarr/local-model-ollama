import { createParamDecorator } from '@nestjs/common';
import { DEFAULT_ORGANIZATION_ID } from '../database/default-organization.js';

/**
 * The organization a request acts for. Every query on tenant data must filter
 * by it. Authentication will replace the fixed value here.
 */
export const CurrentOrganization = createParamDecorator(
  () => DEFAULT_ORGANIZATION_ID,
);
