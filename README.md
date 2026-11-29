# hs-ssom.org

A hands-on cloud practice project: a dynamic website on AWS, built to practice running a
scalable service at very low cost.

> **Status: planning.** The first feature is specified and planned. No application or
> infrastructure code exists yet.

## First feature: walking skeleton

The smallest version that connects every layer. Approved users sign up, then add, list, and
delete private notes. Its purpose is to prove the path from browser to database and back,
deployed through CI.

## Planned architecture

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
| Testing | Vitest, DynamoDB Local, Playwright, k6 |

## Ground rules

The [constitution](.specify/memory/constitution.md) takes precedence over other project
documents. Highlights:

- Cost comes first: a budget exists before any other AWS resource.
- All AWS resources are defined in code.
- Releases come from `main` through CI with human approval. Only the owner runs the
  documented local exceptions: first-time setup, teardown, and rebuild.
- AI agents must not change AWS resources or start or approve releases.
- No long-lived AWS keys, and no secrets in the repository.

## Documentation

| Document | Contents |
|----------|----------|
| [Spec](specs/001-walking-skeleton/spec.md) | What the feature does and why |
| [Plan](specs/001-walking-skeleton/plan.md) | Design, cost, risks, tests, rollback |
| [Contracts](specs/001-walking-skeleton/contracts/) | API, sign-in, and operations |
| [Quickstart](specs/001-walking-skeleton/quickstart.md) | How to validate the feature once built |
| [Decision records](docs/adr/) | Notable decisions and their approval status |

## Workflow

The project is spec-driven, using [Spec Kit](https://github.com/github/spec-kit):
specify, plan, tasks, then implement. The next step is the task list (`/speckit-tasks`).
[ADR 0001](docs/adr/0001-supporting-aws-services.md) must be approved before the services it
proposes are implemented.

Setup and run instructions will be added with the code. Planned tools and commands are in
the [quickstart](specs/001-walking-skeleton/quickstart.md) and
[operations contract](specs/001-walking-skeleton/contracts/operations.md).
