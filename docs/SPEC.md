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
| ORD-08 | **[A]** Order creation takes an idempotency key. A repeated request with the same key, customer and content (products, quantities, coupon) returns the same order. The same key with a different customer or content is rejected. Reason: a retry or a double click must not create a second order, and a reused key must never expose another order or silently ignore a changed cart. |
| ORD-09 | The order keeps a snapshot of product names, prices, discounts and the VAT rate. **[A]** The discount is stored as an amount with the coupon code, not the percentage: the amounts record what was charged, so later coupon changes cannot alter an order. |
| ORD-10 | **[A]** At most 1,000 units of one product per order. It stops absurd orders and, at this catalogue's prices, keeps amounts well within the 32-bit database columns. |

## Pricing

| ID | Requirement |
|---|---|
| PRC-01 | Product prices are in minor units and exclude VAT. All calculations use integers. |
| PRC-02 | The standard VAT rate of the delivery country applies to every product. GB 20% ([gov.uk](https://www.gov.uk/vat-rates)), IE 23% ([revenue.ie](https://www.revenue.ie/en/vat/vat-rates/search-vat-rates/current-vat-rates.aspx)). Checked on 2026-12-28. |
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
| PAY-02 | **[A]** A failed attempt is stored; the payment status stays `pending` and payment can be retried until the deadline. |
| PAY-03 | If an order is unpaid 10 minutes after creation, its payment status becomes `expired`, without any customer activity. |
| PAY-04 | **[A]** Payment at or after the deadline is rejected, even if expiry has not been processed yet. |
| PAY-05 | **[A]** An order is paid at most once, also under concurrent requests. |

## Confirmation email (simulated)

| ID | Requirement |
|---|---|
| EML-01 | A successful payment leads to a confirmation email with the order details. |
| EML-02 | Sending does not delay payment completion. |
| EML-03 | A delivery failure does not change the payment or order status. |
| EML-04 | Temporary failures are retried with delays; after the last attempt the message goes to a dead-letter queue and is not lost. |
| EML-05 | **[A]** A redelivered message does not send a second email once the first is recorded as sent. |
| EML-06 | **[A]** The confirmation is still sent if the order was refunded before it went out (for example after a broker outage). The payment did happen, and the customer should have a record of it. |

## Refunds (simulated)

| ID | Requirement |
|---|---|
| RFD-01 | A customer can request a full refund of a paid order. No partial refunds. |
| RFD-02 | **[A]** The refund completes immediately, and there is no time limit for asking: the brief has no return policy. An order is refunded at most once. |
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
- The web keeps the idempotency key for the browser tab (ORD-08). If the answer to an order is lost, retrying in the same tab returns that order. After a reload, the new quote may be refused because the first order already holds the coupon or the last stock; the order can then be found in the order list by email. If the tab was closed, a retry can create a second order, and the unpaid one expires.
- The order list is not paginated.
- Paying an order that is already paid is answered with a conflict, not with the earlier result.
- Amounts are 32-bit integers in minor units. A much more expensive catalogue would need `BIGINT` columns.
- If the worker crashes, or the database fails, after an email is sent but before that is recorded, the retry sends it again; so can two copies of one message handled at the same moment. Production fix: an idempotency key at the email provider.
- Any failed attempt uses up a retry, also an unavailable database, so with the default delays an outage of about 2.5 minutes dead-letters the email. To send it again, publish `{"orderId": "<id>", "attempt": 1}` to `orders.email` (RabbitMQ management UI, port 15672) and remove the old message from `orders.email.dlq`. Production needs an alert and a replay tool.
- No authentication: anyone who knows an email can see its orders, and anyone who knows an order ID can view, pay or refund it. Production fix: authenticate the customer and check that the order is theirs.
- If the broker loses an expiry message, the order stays `pending`. Payment is still blocked (PAY-04). Production fix: a periodic database sweep.
