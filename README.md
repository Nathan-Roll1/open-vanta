# OpenVanta

An open-source GRC (governance, risk & compliance) platform — a Vanta-style
tool that automates **SOC 2** and **GDPR** compliance: control management,
continuous monitoring, evidence collection, policies, vendor & asset risk,
access reviews, audits, a public Trust Center, security-questionnaire
automation, and privacy (ROPA / DSAR / DPIA / breach) records.

It ships with a fully seeded demo tenant ("Acme Inc.") so you can explore every
module immediately. The data model and seeded content are synthesized from deep
research across ten compliance domains; the write-ups live in
[`docs/research/`](docs/research).

> Not affiliated with or endorsed by Vanta Inc. "Vanta" is referenced only to
> describe the product category.

## Stack

- **Next.js 14** (App Router) + **TypeScript** + **Tailwind CSS**
- **PostgreSQL 16** + **Prisma** ORM
- **NextAuth** (credentials, JWT sessions) with role-based access (Admin /
  Contributor / Auditor / Employee)
- **Recharts** for dashboards, **lucide-react** icons

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Start Postgres (Docker)
docker compose up -d

# 3. Configure environment
cp .env.example .env   # adjust if needed

# 4. Apply schema and seed realistic sample data
npm run db:migrate
npm run db:seed

# 5. Run the dev server
npm run dev
```

Open http://localhost:3000 and sign in with a seeded account:

| Role        | Email                     | Password      |
| ----------- | ------------------------- | ------------- |
| Admin       | admin@acme.com            | password123   |
| Contributor | sam@acme.com              | password123   |
| Auditor     | auditor@external-cpa.com  | password123   |

The Trust Center is public (no login) at http://localhost:3000/trust.

## Scripts

| Script               | Description                          |
| -------------------- | ------------------------------------ |
| `npm run dev`        | Start the dev server                 |
| `npm run build`      | Production build                     |
| `npm run lint`       | ESLint                               |
| `npm run typecheck`  | `tsc --noEmit`                       |
| `npm run db:migrate` | Apply Prisma migrations              |
| `npm run db:seed`    | Seed sample data                     |
| `npm run db:reset`   | Drop, re-migrate and re-seed         |

## Modules

| Area              | Route             | What it covers                                                        |
| ----------------- | ----------------- | --------------------------------------------------------------------- |
| Dashboard         | `/`               | SOC 2 / GDPR readiness, test pass rate, findings, tasks               |
| Frameworks        | `/frameworks`     | SOC 2 TSC (61 criteria) and GDPR (18 articles) with coverage          |
| Controls          | `/controls`       | Unified control library, tests and evidence per control               |
| Monitoring        | `/monitoring`     | Automated control tests across connected systems                      |
| Evidence          | `/evidence`       | Evidence inventory with freshness / expiry tracking                   |
| Policies          | `/policies`       | Policy library, lifecycle and acknowledgement tracking                |
| Audits            | `/audits`         | Audit engagements, control-coverage matrix and CSV workpaper exports  |
| Risk register     | `/risks`          | Likelihood × impact scoring and treatment                             |
| Vendors           | `/vendors`        | Third-party risk, SOC 2 / DPA / sub-processor status                  |
| Inventory         | `/inventory`      | Endpoint posture (MDM) and cloud / app assets                         |
| People            | `/people`         | Background checks, NDAs, training, joiner-mover-leaver checklists      |
| Access reviews    | `/access-reviews` | Periodic user access review (UAR) campaigns                           |
| Questionnaires    | `/questionnaires` | Security-questionnaire automation with a reusable answer library      |
| Privacy (GDPR)    | `/privacy`        | Records of processing, DSARs, DPIAs and breach register               |
| Integrations      | `/integrations`   | Connected systems feeding tests and inventory                         |
| Trust Center      | `/trust`          | Public, shareable security & privacy posture page (no login)          |

## License

[MIT](LICENSE)
