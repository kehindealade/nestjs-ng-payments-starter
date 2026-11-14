# Payments Starter

A NestJS starter for taking payments, refunding and paying out on Paystack and Flutterwave, built on [`@kehindealade/nestjs-ng-payments`](https://github.com/kehindealade/nestjs-ng-payments). Clone it and build your app on top.

## Features

* **Orders and checkout:** create an order, send the customer to the provider's checkout, mark it paid from the verified webhook or the callback.
* **Never trusts the redirect:** the callback re-verifies with the provider, and an order is only paid when the verified amount matches.
* **Refunds that can't happen twice:** the order row is locked during a refund, so two clicks refund once.
* **Payouts that never pay twice:** the payout is saved with its reference before the provider is called; a lost response is recovered by reference, never resent.
* **Bank ids across providers:** pick `kuda` or `access` once; the right Paystack or Flutterwave code is used.
* **Audit trail:** every paid, refunded or mismatched order writes an `order_events` row.
* **Tests without keys:** the e2e suite runs on Postgres with fake providers from the package's testing module.

## Requirements & Setup

* Node.js (20+)
* Docker (Postgres)
* Paystack and/or Flutterwave test keys (free, no documents needed for test mode)

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables, then add your test keys
cp .env.example .env

# 3. Start the database
docker compose up -d

# 4. Start the API
npm run start:dev
```

Docs: [http://localhost:3000/api](http://localhost:3000/api)

5. Point both dashboards' webhook URL at `https://<your-public-url>/webhooks/payments`, and set the same secret hash in Flutterwave as `FLUTTERWAVE_SECRET_HASH`. Locally, a tunnel such as `cloudflared tunnel --url http://localhost:3000` gives you a public URL.

## Try it

```bash
curl -X POST localhost:3000/orders -H 'content-type: application/json' -d '{"email":"buyer@example.com","amount":5600.50}'
# open checkoutUrl, pay with Paystack's test card 4084 0840 8408 4081, CVV 408, any future expiry

curl localhost:3000/banks
curl -X POST localhost:3000/payouts -H 'content-type: application/json' -d '{"amount":1500,"accountNumber":"0690000032","bank":"access"}'
```

Payouts need a provider account that is allowed to send transfers, which unverified test accounts usually are not.

## Tests

The e2e suite runs against the docker Postgres with fake payment providers, so it needs no keys.

```bash
npm run test:e2e
```

## Notes

* The package is installed from `vendor/` until it is published to npm; then switch to `"@kehindealade/nestjs-ng-payments": "^0.1.0"`.
* There is no auth on these routes. Add your own before going live.
