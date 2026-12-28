import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  idempotencyKeySchema,
  orderRequestSchema,
  ordersQuerySchema,
  paymentRequestSchema,
  type OrderDto,
  type OrderRequestDto,
  type PaymentRequestDto,
  type QuoteDto,
} from '@fena/contracts';
import { CreateOrder } from '../application/create-order.js';
import { OrderQueries } from '../application/order-queries.js';
import { PayOrder } from '../application/pay-order.js';
import { QuoteOrder } from '../application/quote-order.js';
import { RefundOrder } from '../application/refund-order.js';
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
    private readonly payOrder: PayOrder,
    private readonly refundOrder: RefundOrder,
    private readonly queries: OrderQueries,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(ordersQuerySchema)) { email }: { email: string },
  ): Promise<OrderDto[]> {
    const orders = await this.queries.byEmail(email);
    const now = new Date();
    return orders.map((order) => toOrderDto(order, now));
  }

  @Get(':id')
  async details(@Param('id') id: string): Promise<OrderDto> {
    return toOrderDto(await this.queries.byId(id), new Date());
  }

  @Post(':id/payments')
  @HttpCode(200)
  async pay(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(paymentRequestSchema)) { outcome }: PaymentRequestDto,
  ): Promise<OrderDto> {
    return toOrderDto(await this.payOrder.execute(id, outcome), new Date());
  }

  @Post(':id/refund')
  @HttpCode(200)
  async refund(@Param('id') id: string): Promise<OrderDto> {
    return toOrderDto(await this.refundOrder.execute(id), new Date());
  }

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
