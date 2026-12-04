# hs-ssom.org

A hands-on cloud practice project: a dynamic website on AWS, built to practice running a
scalable service at very low cost.

> **Status (2026-12-04): the first feature runs in a dev environment.** Approved users sign
> up, then add, list, and delete private notes. Some final checks by the owner are still
> open ([tasks](specs/001-walking-skeleton/tasks.md)). There is no production environment.

## Architecture

```text
Browser ─> CloudFront ─┬─> S3 (React app)
                       └─> /api/* ─> API Gateway ─> Lambda (Hono) ─> DynamoDB
Sign-in: Cognito
```

| Area | Choice |
|------|--------|
| Web | React, TypeScript, Vite, TanStack Router and Query |
| API | Node.js, TypeScript, Hono, Zod on AWS Lambda |
| Data and sign-in | DynamoDB (on-demand), Cognito |
| Infrastructure | OpenTofu, AWS `us-east-2` |
| Delivery | GitHub Actions with short-lived AWS credentials (OIDC) |
| Testing | Vitest, DynamoDB Local, Playwright |

## Working locally

Needs Node.js 24 and a container runtime such as Docker.

```sh
npm ci
npm run check
npm test
docker compose up -d
npm run test:integration
npm run dev            # http://localhost:5173
```

Signing in locally needs a deployed dev environment
([how](docs/operations.md#current-dev-status)).

## Ground rules

The [constitution](.specify/memory/constitution.md) takes precedence over other project
documents. Highlights:

- Cost comes first: a budget exists before any other AWS resource.
- All AWS resources are defined in code.
- Releases come from `main` through CI with human approval. Only the owner runs the
  documented local exceptions: first-time setup, bootstrap updates, teardown, and rebuild.
- AI agents must not change AWS resources or start or approve releases.
- No long-lived AWS keys, and no secrets in the repository.

## Documentation

| Document | Contents |
|----------|----------|
| [Setup](docs/setup.md) | First-time GitHub and AWS setup (owner) |
| [Operations](docs/operations.md) | Status, teardown, rebuild, addresses, diagnosis, cost |
| [Spec](specs/001-walking-skeleton/spec.md) and [plan](specs/001-walking-skeleton/plan.md) | What the first feature does, its design and cost |
| [Contracts](specs/001-walking-skeleton/contracts/) | API, sign-in, and commands |
| [Verification record](specs/001-walking-skeleton/verification.md) | What has been checked, and what has not |
| [Decision records](docs/adr/) | Notable decisions |

The project is spec-driven, using [Spec Kit](https://github.com/github/spec-kit):
specify, plan, tasks, then implement.
