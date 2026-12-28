# hs-ssom.org

The website of the Holy Spirit Supernatural School of Ministry (HS-SSOM), and a hands-on
cloud practice project: a dynamic website on AWS, built to practice running a scalable
service at very low cost. Its look is set by the [brand style](docs/design/README.md).

> **Status (2026-12-20): dev runs at <https://dev.hs-ssom.org>.** Approved users sign up
> and open their courses. Administrators manage people, classes, and years; support can look
> as a role or a person. In Teach, teachers prepare a syllabus and each week of a class (written
> text with tables, pictures, and YouTube videos, and PDF and Word documents) and open each when it
> is ready; the students placed there read what is open ([spec 010](docs/specs/010-teach-and-weeks/spec.md)). The
> [first feature](docs/specs/001-walking-skeleton/verification.md), the
> [domain work](docs/specs/002-custom-domain/verification.md), and the
> [branding](docs/specs/003-site-branding/verification.md) are closed; each record says what
> was not verified. Private notes are built but hidden
> ([spec 011](docs/specs/011-hide-notes/spec.md)). There is no production environment yet: it is built and
> ready for the owner to set up ([production guide](docs/production.md), [spec 014](docs/specs/014-production/spec.md)).

## Architecture

```text
Browser ─> CloudFront ─┬─> S3 (React app)
                       └─> /api/* ─> API Gateway ─> Lambda (Hono) ─> DynamoDB
Course files: browser <─> private S3 bucket, by short-lived signed links
Videos: browser ─> YouTube's privacy-enhanced player, only after Play (ADR 0025)
Sign-in: Cognito, with a password or Login with Amazon
Name: dev.hs-ssom.org (records at Squarespace, certificate from ACM)
```

| Area | Choice |
|------|--------|
| Web | React, TypeScript, Vite, TanStack Router and Query |
| API | Node.js, TypeScript, Hono, Zod on AWS Lambda |
| Data, files, and sign-in | DynamoDB (on-demand), S3 (private), Cognito |
| Infrastructure | OpenTofu, AWS `us-east-2` |
| Delivery | GitHub Actions with short-lived AWS credentials (OIDC) |
| Testing | Vitest, DynamoDB Local, Playwright |

## Who can do what

Anyone can sign up with an email address and verify it, or choose **Continue with Amazon**,
then gives a name and waits. Amazon's address is not taken on trust: a new person proves it
with an emailed code, and someone who already has an account signs in with its password once
before Amazon is connected to it. An
administrator approves or declines each person and gives them a role: guest, student,
teacher, administrator, or support. Roles decide what a person may do; the service checks
this on every request, so hiding a button protects nothing. Administrators manage people,
classes, and year levels and can suspend or restore a person. Support can look at the site as
a role or as a person for 30 minutes, with nothing changeable; every such session and every
access change is recorded. The [access table](docs/specs/004-roles-and-admin/contracts/access.md)
is the exact list.

## Working locally

Needs Node.js 24 and a container runtime such as Docker.

```sh
npm ci
npm run check
npm test
docker compose up -d
npm run test:integration
npm run dev            # http://localhost:5173
npm run build && npm run test:browser   # the built site in a browser, without AWS
```

Signing in locally needs a deployed dev environment
([how](docs/operations.md#current-dev-status)).

## Ground rules

The [constitution](.specify/memory/constitution.md) takes precedence over other project
documents. Highlights:

- Cost comes first: a budget exists before any other AWS resource.
- All AWS resources are defined in code.
- Releases come from `main` through CI with an approval: the owner's, or for dev the
  `senior-engineer` agent's. Only the owner runs the
  documented local exceptions: first-time setup, bootstrap updates, teardown, and rebuild.
- AI agents must not change AWS resources, except through that release to dev. Only the owner
  releases production.
- No long-lived AWS keys, and no secrets in the repository.

## Documentation

| Document | Contents |
|----------|----------|
| [System design](docs/architecture/README.md) | Diagram of the AWS services and how they work together |
| [Setup](docs/setup.md) | First-time GitHub and AWS setup (owner) |
| [Operations](docs/operations.md) | Status, teardown, rebuild, addresses, diagnosis, cost |
| [Production](docs/production.md) | Setting production up, releasing, going back, and restoring (owner) |
| [Own domain](docs/operations.md#own-domain) | The domain's records, alerts, and the way back |
| [Domain spec](docs/specs/002-custom-domain/spec.md), [plan](docs/specs/002-custom-domain/plan.md), and [record](docs/specs/002-custom-domain/verification.md) | What the domain feature does, its design, cost, and checks |
| [Roles and admin spec](docs/specs/004-roles-and-admin/spec.md), [plan](docs/specs/004-roles-and-admin/plan.md), and [record](docs/specs/004-roles-and-admin/verification.md) | Sign-up, approval, roles, classes, and support |
| [Course spec](docs/specs/005-course-management/spec.md), [plan](docs/specs/005-course-management/plan.md), and [record](docs/specs/005-course-management/verification.md) | Courses, written text, documents, and who may see them |
| [Teach and weeks spec](docs/specs/010-teach-and-weeks/spec.md), [plan](docs/specs/010-teach-and-weeks/plan.md), and [record](docs/specs/010-teach-and-weeks/verification.md) | Preparing classes week by week, and what students see |
| [Amazon sign-in spec](docs/specs/006-amazon-sign-in/spec.md), [plan](docs/specs/006-amazon-sign-in/plan.md), [record](docs/specs/006-amazon-sign-in/verification.md), and [owner's steps](docs/amazon-sign-in.md) | Continue with Amazon, and connecting it to an existing account |
| [Spec](docs/specs/001-walking-skeleton/spec.md) and [plan](docs/specs/001-walking-skeleton/plan.md) | What the first feature does, its design and cost |
| [Contracts](docs/specs/001-walking-skeleton/contracts/) | API, sign-in, and commands |
| [Future ideas](docs/future-ideas.md) | Ideas to consider later. None is approved or planned |
| [Verification record](docs/specs/001-walking-skeleton/verification.md) | What has been checked, and what has not |
| [Decision records](docs/adr/) | Notable decisions |

The project is spec-driven, using [Spec Kit](https://github.com/github/spec-kit):
specify, plan, tasks, then implement.
