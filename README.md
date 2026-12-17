# WhatsApp Store Assistant — Arabic sales bot for an online store

![Chat simulator](docs/screenshots/chat-demo.png)

[![Node.js](https://img.shields.io/badge/Node.js-22.5%2B-339933)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-built--in-003b57)](https://sqlite.org/)

A WhatsApp bot for a small store: it shows products and prices, builds the order, takes the address, confirms it, and lets the merchant follow and update the order — with a local chat you can try before connecting any Meta account.

Runs entirely on your own machine. There is no live demo: the bot is meant to be run locally and connected to a WhatsApp Business number.

---

## The problem

A small store selling through WhatsApp answers the same four questions all day — what do you have, how much is it, is it in stock, when will it arrive — and then copies the order into a notebook. Every answer is a chance to lose a sale by replying late.

This bot answers from a real catalogue with real stock, assembles the order in a cart, collects the delivery address, and stores the order where the merchant can see it and move it through shipping. It is deliberately a single small service: SQLite for storage, Express for the webhook, and a Meta adapter that can be switched on when the store is ready.

---

## What it does

- **Product catalogue and prices** from `data/products.json`, with stock kept in SQLite.
- **Order building** — cart, quantity checks against stock, address capture, confirmation.
- **Order tracking** for the customer and a merchant view of new orders.
- **Merchant admin API** — list orders, change an order status, update stock, with a bearer token.
- **Human handoff** — a customer asking for a person gets flagged for the merchant.
- **Local chat UI** — a WhatsApp-style page at `localhost:3000` and a terminal chat (`npm run chat`), so the whole flow can be tested without Meta.
- **Meta Cloud API adapter** — webhook verification, `X-Hub-Signature-256` signature check, duplicate message suppression, and the 24-hour reply window handled honestly.
- **Optional AI answers** for open questions, off unless a key is configured.

---

## Stack

| Layer | Choice |
| --- | --- |
| Server | Node.js 22.5+, Express |
| Storage | Built-in `node:sqlite` (`data/store.db`) |
| Channel | Local chat UI; Meta WhatsApp Cloud API adapter for a real number |
| Tests | `node:test` (16 tests, including signed webhook payloads) |

---

## Run it locally

Requires Node.js 22.5 or newer.

```bash
npm install
npm start                # http://localhost:3000  (WhatsApp-style chat)
npm run chat             # chat in the terminal, no server
npm run demo             # a scripted conversation (server running)
npm test                 # tests
```

Edit `data/products.json` (id, name, price, stock, description) before the first run; after that, stock lives in `data/store.db`.

To connect a real number, copy `.env.example` to `.env`, set `ADAPTER=meta` with `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` and `OWNER_WAID`, expose the server through a tunnel, and point the Meta webhook at `/webhook`.

---

## Author

**Hady Sleam** — full-stack developer (Node.js, Laravel, SQL).

- GitHub: [@hadysleam-afk](https://github.com/hadysleam-afk)
- Portfolio: [hady-portfolio.pages.dev](https://hady-portfolio.pages.dev)

---

## Honest limits

- The Meta adapter is written and tested against simulated signed payloads, but it has **not** been run against a real WhatsApp Business account.
- The AI answers are tested against a stub API, not a real key.
- Payment is cash on delivery only; there is no online payment.
- The merchant side is an API, not a dashboard UI.
