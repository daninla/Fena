/** Delivery state of the confirmation email, one record per order. */
export interface EmailNotificationRepository {
  isSent(orderId: string): Promise<boolean>;
  recordAttempt(orderId: string, result: 'sent' | 'failed'): Promise<void>;
  /** No further attempts will be made. */
  markFailed(orderId: string): Promise<void>;
}
