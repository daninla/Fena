/** Configuration the use cases need; the module supplies the values. */
export abstract class OrderingSettings {
  abstract readonly paymentWindowSeconds: number;
}
