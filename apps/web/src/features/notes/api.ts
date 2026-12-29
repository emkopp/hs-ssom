// Calls to the notes API (contracts/api.openapi.yaml). Locally and in AWS the API is at
// /api on the site's own address. Every answer is checked against the shared schemas.
import {
  errorBodySchema,
  noteListSchema,
  noteSchema,
  type ErrorCode,
  type Note,
} from '@hs-ssom/shared';
import type { z } from 'zod';
import { SignInUnreachableError } from '../../auth/auth.ts';

/** What the notes page needs from sign-in. */
export interface NotesAuth {
  /** The current access token, or null when signed out. */
  accessToken(): string | null;
  /** Tries once to get a new token. */
  refresh(): Promise<boolean>;
  /** Starts sign-in again. A button passes whether its box was ticked. */
  signIn(choice?: { keep: boolean }): void;
}

/** The API refused the sign-in, and one refresh did not help. */
export class SignInRequiredError extends Error {
  override name = 'SignInRequiredError';
}

export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number | undefined;
  /** Identifies the request in the server's logs. */
  readonly correlationId: string | undefined;
  /** Why the API refused, when it said. */
  readonly code: ErrorCode | undefined;

  constructor(
    details: {
      status?: number;
      correlationId?: string | undefined;
      code?: ErrorCode | undefined;
    } = {},
  ) {
    super('The request failed.');
    this.status = details.status;
    this.correlationId = details.correlationId;
    this.code = details.code;
  }
}

interface RequestOptions {
  method?: 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

async function send(auth: NotesAuth, path: string, options: RequestOptions): Promise<Response> {
  const attempt = async () => {
    const token = auth.accessToken();
    if (token === null) throw new SignInRequiredError();
    try {
      return await fetch(path, {
        ...options,
        headers: { ...options.headers, authorization: `Bearer ${token}` },
      });
    } catch {
      // No answer, for example when offline.
      throw new ApiError();
    }
  };

  const first = await attempt();
  if (first.status !== 401) return first;
  const renewed = await auth.refresh().catch((error: unknown) => {
    // A kept sign-in that could not be renewed has not ended: as with no connection.
    if (error instanceof SignInUnreachableError) throw new ApiError();
    throw error;
  });
  if (!renewed) throw new SignInRequiredError();
  // The same request, including any idempotency key, with the new token.
  const second = await attempt();
  if (second.status === 401) throw new SignInRequiredError();
  return second;
}

/** Turns a refusal into an error that carries the reference for the server's logs. */
function failureOf(response: Response, body: unknown): ApiError {
  const failure = errorBodySchema.safeParse(body);
  return new ApiError({
    status: response.status,
    code: failure.success ? failure.data.error.code : undefined,
    correlationId: failure.success
      ? failure.data.correlationId
      : (response.headers.get('x-correlation-id') ?? undefined),
  });
}

export async function request<T>(
  auth: NotesAuth,
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const response = await send(auth, path, options);
  const body: unknown = await response.json().catch(() => undefined);
  const header = response.headers.get('x-correlation-id') ?? undefined;

  if (!response.ok) throw failureOf(response, body);

  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError({ status: response.status, correlationId: header });
  return parsed.data;
}

/** For a change that answers with nothing. */
export async function requestNothing(
  auth: NotesAuth,
  path: string,
  options: RequestOptions,
): Promise<void> {
  const response = await send(auth, path, options);
  // Exactly 204: another success, such as a web page, would not mean it was done.
  if (response.status === 204) return;
  throw failureOf(response, await response.json().catch(() => undefined));
}

export function listNotes(auth: NotesAuth, cursor: string | null) {
  const query = cursor === null ? '' : `?${new URLSearchParams({ cursor })}`;
  return request(auth, `/api/notes${query}`, noteListSchema);
}

/** Succeeds also when the note is already gone, for example deleted in another tab. */
export function deleteNote(auth: NotesAuth, id: string): Promise<void> {
  return requestNothing(auth, `/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Sending the same key and text again returns the first note instead of adding another. */
export function createNote(auth: NotesAuth, text: string, idempotencyKey: string): Promise<Note> {
  return request(auth, '/api/notes', noteSchema, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
    body: JSON.stringify({ text }),
  });
}
