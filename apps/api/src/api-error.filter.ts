import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ErrorDto } from '@fena/contracts';
import type { Response } from 'express';
import { DomainError } from './modules/orders/domain/domain-error.js';

const domainStatus: Record<string, HttpStatus> = {
  CUSTOMER_NOT_FOUND: HttpStatus.NOT_FOUND,
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  ORDER_NOT_FOUND: HttpStatus.NOT_FOUND,
  INSUFFICIENT_STOCK: HttpStatus.CONFLICT,
  COUPON_ALREADY_USED: HttpStatus.CONFLICT,
  IDEMPOTENCY_KEY_REUSED: HttpStatus.CONFLICT,
  ORDER_NOT_PAYABLE: HttpStatus.CONFLICT,
  PAYMENT_DEADLINE_PASSED: HttpStatus.CONFLICT,
  ORDER_NOT_REFUNDABLE: HttpStatus.CONFLICT,
  ORDER_STATE_CHANGED: HttpStatus.CONFLICT,
};

/** Every failed request is answered with the same `{ code, message }` shape. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const [status, body] = this.describe(error);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }

  private describe(error: unknown): [number, ErrorDto] {
    if (error instanceof DomainError) {
      const status = domainStatus[error.code] ?? HttpStatus.UNPROCESSABLE_ENTITY;
      return [status, { code: error.code, message: error.message }];
    }

    if (error instanceof HttpException) {
      const status = error.getStatus();
      const response = error.getResponse() as Partial<ErrorDto>;
      const code =
        response.code ??
        (status === HttpStatus.BAD_REQUEST ? 'INVALID_REQUEST' : (HttpStatus[status] ?? 'ERROR'));
      return [status, { code, message: response.message ?? error.message }];
    }

    // Unexpected: log it here, tell the client nothing about the internals.
    this.logger.error(error);
    return [
      HttpStatus.INTERNAL_SERVER_ERROR,
      { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    ];
  }
}
