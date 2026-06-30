---
name: testing-compliance-app
description: Run and test the OpenVanta SOC2/GDPR compliance app. Use when verifying UI/data changes to the Next.js compliance tool (detail pages, controls, evidence, seed data).
---

# Testing the OpenVanta compliance app

Self-contained Next.js 14 app (repo root of `open-vanta`). Test it **locally** —
there is no preview deployment of this app.

## Run it locally
```bash
docker compose up -d                               # Postgres 16 (user/pw: openvanta/openvanta)
set -a && source .env && set +a
npx prisma db push --force-reset --skip-generate   # reset schema (drops data)
npm run db:seed                                     # ~700 interlinked records
npm run dev                                         # http://localhost:3000
```
Login is prefilled: `admin@acme.com` / `password123` (RBAC: Admin/Contributor/Auditor/Employee).

Quality gates: `npm run lint`, `npm run typecheck`, `npm run build` (all should pass).

## Gotchas
- Re-seeding without `--force-reset` fails on unique constraints (e.g. risk `refId`). Always `db push --force-reset` before `db:seed`.
- `prisma/seed.ts` is type-checked; enum values must match `schema.prisma` exactly
  (e.g. `EvidenceType` = DOCUMENT/SCREENSHOT/CONFIG_EXPORT/LOG/TICKET/ATTESTATION — there is **no** REPORT).
- Seed maps control codes (e.g. `CC6.7`) → db ids via `controlByCode`. Use `.filter(Boolean)`
  when linking by code so a typo'd/absent code is skipped rather than crashing.
- `/` and module routes return 307 → /login when unauthenticated; that's expected, not a failure.

## What to verify (golden path)
List rows in Vendors/Risks/People are `<Link>`s into `/<module>/[id]` detail pages:
- Vendors → vendor detail: due-diligence (PII/SOC2/DPA), review history.
- Risks → risk detail: Likelihood × Impact = Score.
- People → employee detail: system accounts + policy acknowledgements.
- Controls → control detail: Automated tests + Evidence card. The Controls list
  "Evidence" column should be non-zero for many controls (evidence seeded broadly).
- Regression: Controls status filter pills set `?status=FAILING|OK|...` and narrow the table.

## Devin Secrets Needed
None — fully local app with demo credentials. No external API keys required.
