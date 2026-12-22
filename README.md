<div align="center">

<img src="assets/banner.svg" alt="PHINE-ERP — Financial Command System" width="100%" />

# PHINE-ERP — Financial Command System

> School finance ERP: fees, vouchers, approvals and audit trail

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge) ![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=for-the-badge&logo=vercel)

</div>

<div align="center">

### Live demo

**[Open the live site here](https://phine-erp-one.vercel.app)**

</div>

## About

A financial command system for the Pine Hills group: income and expense entry with edit-request approvals, chart of accounts, tax slabs, programs and role-gated access for MD / Accounts Office / Principal. Built as a production ERP on Next.js with Prisma.

## Features

- Income & expense registers with per-entry audit trail
- Edit-request workflow (request → approve → apply)
- Chart of accounts, tax slabs and programme management
- Role-based access (MD, Accounts, Principal)
- Prisma + PostgreSQL persistence
- Deterministic journal intelligence with honest engine labeling

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 · TypeScript · Tailwind CSS · Prisma · PostgreSQL |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS |
| Hosting | Vercel |

## Getting started

```bash
# clone
git clone https://github.com/Muhammad-Whiz/phine-erp.git
cd phine-erp

# install
npm install

# run the dev server
npm run dev

# production build
npm run build
```

## Environment

No real credentials are stored in this repository. If the app needs environment
variables, copy `.env.example` (placeholders only) and fill in your own values:

```bash
cp .env.example .env   # if provided
```

## Project structure

```
phine-erp/
├── src/            # application source (Next.js App Router)
├── public/         # static assets
├── package.json
└── README.md
```

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

Built by **[Muhammad Hammad](https://github.com/Muhammad-Whiz)** · Islamabad / Abbottabad, Pakistan

</div>
