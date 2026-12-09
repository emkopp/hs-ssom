# ADR 0020: Course content: editor, PDF reading, and private files

- Status: Accepted (approved by the owner on 2026-12-08)
- Date: 2026-12-08

## Context

Spec 005 needs rich text written and pasted safely, PDF and Word files up to 10 MB, PDFs read in
the page, and nothing publicly readable. Lambda requests and responses stop at 6 MB. The
constitution requires an approved ADR for a new framework or service (III.5).

## Decision

1. **Editor**: TipTap. Text is stored as its structured document and checked by a strict schema,
   never as HTML.
2. **PDF reading**: PDF.js, because phone browsers do not show PDFs inside a page.
3. **Files**: a second private S3 bucket. The browser uploads and downloads with signed links
   valid for 5 minutes, made only after the access check.
4. **Browser security rules**: add the files bucket to `connect-src` and add `worker-src 'self'`.
5. **Permissions ceiling**: allow functions to read, write, and delete objects in the dev files
   bucket. The owner applies this in `infra/bootstrap`.

## Consequences

- Two new web libraries make the site's download larger; both load only on the pages that use
  them.
- Signed links go to S3's address, not through CloudFront. This is authenticated, short-lived
  access, not public access (VI.3). Anyone given a link can use it until it expires.
- Files are not scanned for malware; only teachers and administrators can add them.
- Local development uses an in-memory stand-in for the bucket.
