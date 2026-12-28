import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service.js';
import { ProductReader, type CatalogProduct } from '../application/product-reader.js';

@Injectable()
export class PrismaProductReader extends ProductReader {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findAll(): Promise<CatalogProduct[]> {
    return this.prisma.product.findMany({ orderBy: { name: 'asc' } });
  }
}
