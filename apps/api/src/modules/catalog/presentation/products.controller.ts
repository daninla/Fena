import { Controller, Get } from '@nestjs/common';
import type { ProductDto } from '@fena/contracts';
import { ProductReader } from '../application/product-reader.js';

/** A plain read: there is no business rule here that would justify a use case. */
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductReader) {}

  @Get()
  list(): Promise<ProductDto[]> {
    return this.products.findAll();
  }
}
