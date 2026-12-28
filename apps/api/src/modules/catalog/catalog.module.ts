import { Module } from '@nestjs/common';
import { ProductReader } from './application/product-reader.js';
import { PrismaProductReader } from './infrastructure/prisma-product-reader.js';
import { ProductsController } from './presentation/products.controller.js';

@Module({
  controllers: [ProductsController],
  providers: [{ provide: ProductReader, useClass: PrismaProductReader }],
})
export class CatalogModule {}
