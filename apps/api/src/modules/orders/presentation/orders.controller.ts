import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import {
  idempotencyKeySchema,
  orderRequestSchema,
  type OrderDto,
  type OrderRequestDto,
  type QuoteDto,
} from '@fena/contracts';
import { CreateOrder } from '../application/create-order.js';
import { QuoteOrder } from '../application/quote-order.js';
import { toOrderDto, toQuoteDto } from './order.presenter.js';
import { ZodValidationPipe } from './validation.js';

const body = new ZodValidationPipe(orderRequestSchema);
// Nest does not run pipes passed to @Headers, so the header is checked in the handler.
const idempotencyKeyPipe = new ZodValidationPipe(idempotencyKeySchema);

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly createOrder: CreateOrder,
    private readonly quoteOrder: QuoteOrder,
  ) {}

  @Post('quote')
  @HttpCode(200)
  async quote(@Body(body) request: OrderRequestDto): Promise<QuoteDto> {
    return toQuoteDto(await this.quoteOrder.execute(request));
  }

  @Post()
  async create(
    @Body(body) request: OrderRequestDto,
    @Headers('idempotency-key') header: string | undefined,
  ): Promise<OrderDto> {
    const idempotencyKey = idempotencyKeyPipe.transform(header);
    const order = await this.createOrder.execute({ ...request, idempotencyKey });
    // The server clock only decides which buttons to show, never whether payment is valid.
    return toOrderDto(order, new Date());
  }
}
