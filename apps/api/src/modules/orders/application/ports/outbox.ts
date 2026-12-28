/** Messages stored in the same transaction as the change that causes them. */
export interface Outbox {
  add(type: string, payload: Record<string, string>): Promise<void>;
}
