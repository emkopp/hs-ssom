// Error body of the API. Matches the Error schema in
// docs/specs/001-walking-skeleton/contracts/api.openapi.yaml.
import { z } from 'zod';

export const errorCodeSchema = z.enum([
  'invalid_request',
  'idempotency_key_reused',
  'payload_too_large',
  'unsupported_media_type',
  'retry_later',
  'internal_error',
  'forbidden',
  'not_found',
  'conflict',
  'last_administrator',
  'not_retired',
  'people_placed',
  'not_accepted',
  'picture_missing',
  'too_large',
  'too_many_requests',
  'link_expired',
  'already_recorded',
  'in_use',
  'not_closed',
  'people_attached',
  'class_full',
  'too_many_classes',
  'courses_moving',
]);

export const errorBodySchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
  }),
  correlationId: z.string(),
});

export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ErrorBody = z.infer<typeof errorBodySchema>;
