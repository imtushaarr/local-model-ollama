import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Requires changes to be sent as JSON. Another website cannot do that to a
 * local API without a CORS preflight, which is never granted.
 */
@Injectable()
export class JsonRequestsGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const type = request.headers['content-type']?.split(';')[0].trim();
    if (type?.toLowerCase() === 'application/json') return true;
    throw new UnsupportedMediaTypeException('Send application/json');
  }
}
