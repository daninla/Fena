export interface CatalogProduct {
  id: string;
  name: string;
  shortDescription: string;
  category: 'furniture' | 'electronics' | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  priceGbpMinor: number | null;
  priceEurMinor: number | null;
}

export abstract class ProductReader {
  abstract findAll(): Promise<CatalogProduct[]>;
}
