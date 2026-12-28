# Specification: Orders module

Customers and products already exist. Their management and authentication are out of scope. **[A]** marks an assumption made where the brief is silent.

## Order creation

| ID | Requirement |
|---|---|
| ORD-01 | A customer browses products and creates an order with one or more products in chosen quantities. |
| ORD-02 | An email is required. Unknown email: the order is rejected. **[A]** Matching ignores case and surrounding spaces. |
| ORD-03 | **[A]** The currency is the customer's `orderCurrency`. A product without a price in it cannot be ordered. |
| ORD-04 | **[A]** The delivery country is the customer's `deliveryCountry` (GB or IE). It is independent of the currency. |
| ORD-05 | **[A]** Stock is reserved when the order is created. Without `allowSellingWhenOutOfStock`, the quantity must not exceed stock. |
| ORD-06 | **[A]** With `allowSellingWhenOutOfStock`, the order stores the quantity actually reserved (`min(quantity, stock)`) and later restores exactly that. |
| ORD-07 | **[A]** Quantities are positive integers. Repeated lines of one product are merged. |
| ORD-08 | **[A]** A repeated request with the same idempotency key returns the same order. |
| ORD-09 | The order keeps a snapshot of product names, prices, discounts and the VAT rate. |

## Pricing

| ID | Requirement |
|---|---|
| PRC-01 | Product prices are in minor units and exclude VAT. All calculations use integers. |
| PRC-02 | The standard VAT rate of the delivery country applies to every product. Expected GB 20%, IE 23%; to be verified with official sources before implementation. |
| PRC-03 | **[A]** Discount is applied before VAT. |
| PRC-04 | **[A]** Discount and VAT are calculated per line and rounded half-up. Order totals are sums of lines. |
| PRC-05 | **[A]** A server quote shows subtotal, discount, VAT and total before ordering, using the same code as order creation. |
| PRC-06 | **[A]** The catalogue, seen before the email is known, shows available prices without VAT and says so. |

## Coupons

| ID | Requirement |
|---|---|
| CPN-01 | A coupon belongs to a customer. Unknown, another customer's or expired coupons are rejected. |
| CPN-02 | **[A]** One coupon per order. |
| CPN-03 | **[A]** A category coupon discounts only lines of its category and is rejected if none match. A coupon without category discounts every line. |
| CPN-04 | **[A]** A coupon is single-use: reserved by the order, released on expiry, not returned after a refund. |

## Payments and expiry

| ID | Requirement |
|---|---|
| PAY-01 | A customer can simulate a successful or a failed payment. |
| PAY-02 | **[A]** A failed attempt is stored; the order stays `pending` and payment can be retried until the deadline. |
| PAY-03 | An order unpaid 10 minutes after creation becomes `expired`, without any customer activity. |
| PAY-04 | **[A]** Payment after the deadline is rejected, even if expiry has not been processed yet. |
| PAY-05 | **[A]** An order is paid at most once, also under concurrent requests. |

## Confirmation email (simulated)

| ID | Requirement |
|---|---|
| EML-01 | A successful payment leads to a confirmation email with the order details. |
| EML-02 | Sending does not delay payment completion. |
| EML-03 | A delivery failure does not change the payment or order status. |
| EML-04 | Temporary failures are retried with delays; after the last attempt the message goes to a dead-letter queue and is not lost. |
| EML-05 | **[A]** A redelivered message does not send a second email once the first is recorded as sent. |

## Refunds (simulated)

| ID | Requirement |
|---|---|
| RFD-01 | A customer can request a full refund of a paid order. No partial refunds. |
| RFD-02 | **[A]** The refund completes immediately. An order is refunded at most once. |
| RFD-03 | **[A]** Reserved stock is returned. |

## Order management and UI

| ID | Requirement |
|---|---|
| MNG-01 | **[A]** A list of orders for a given email. |
| MNG-02 | Order details with products, quantities, discounts, VAT, total and both statuses. |
| MNG-03 | Only actions allowed in the current state are offered. |
| UI-01 | The interface is usable on phone and desktop screens. |

## Statuses

| Event | Order status | Payment status | Effects |
|---|---|---|---|
| Created | `awaiting_payment` | `pending` | Stock and coupon reserved |
| Failed payment | unchanged | `pending` | Attempt stored |
| Paid | `confirmed` | `paid` | `completedOrdersCount` +1, email queued |
| Deadline passed | `cancelled` | `expired` | Stock and coupon released, `abandonedOrdersCount` +1 |
| Refunded | `refunded` | `refunded` | Stock returned, `completedOrdersCount` −1 |

No other transitions are allowed.

## Why these assumptions
- **Reserve on creation:** a customer never pays for goods that are already gone. The 10-minute limit bounds how long stock is blocked.
- **Single-use coupons:** the usual expectation for a personal discount; reuse would lose money silently.
- **Retry after failure:** a declined card should not force the customer to rebuild the order.
- **Instant refund:** no provider exists, so an intermediate state would add code without behaviour.
- **Completed count goes down on refund:** a refunded order is not a completed purchase.

## Known limitations
- If the worker crashes after sending an email but before recording it, the retry sends it again. Production fix: an idempotency key at the email provider.
- No authentication: anyone who knows an email can see its orders.
- If the broker loses an expiry message, the order stays `pending`. Payment is still blocked (PAY-04). Production fix: a periodic database sweep.
