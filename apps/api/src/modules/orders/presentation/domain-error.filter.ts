import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from '../domain/domain-error.js';

const statusByCode: Record<string, HttpStatus> = {
  CUSTOMER_NOT_FOUND: HttpStatus.NOT_FOUND,
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  INSUFFICIENT_STOCK: HttpStatus.CONFLICT,
  COUPON_ALREADY_USED: HttpStatus.CONFLICT,
  IDEMPOTENCY_KEY_REUSED: HttpStatus.CONFLICT,
};

/** Translates broken business rules into responses; other rules become 422. */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  catch({ code, message }: DomainError, host: ArgumentsHost): void {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(statusByCode[code] ?? HttpStatus.UNPROCESSABLE_ENTITY)
      .json({ code, message });
  }
}
