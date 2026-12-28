// Signing in with another provider (docs/specs/006-amazon-sign-in/contracts/api.md). These
// describe a sign-in that came from a provider and has no account here yet.
import { z } from 'zod';

/**
 * What the person can do next (data-model.md "States of an Amazon sign-in with no person
 * record"): connect with their password, prove their address with a code, or nothing.
 */
export const SIGNIN_STEPS = ['password', 'code', 'taken', 'no-email'] as const;

export const signinSchema = z.strictObject({
  provider: z.enum(['amazon']),
  next: z.enum(SIGNIN_STEPS),
  /** The address the provider gave. It is not proven. */
  email: z.string().nullable(),
});

export const signinCodeSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

/** 32 random bytes, written as text. */
export const linkTokenSchema = z.strictObject({
  linkToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export type Signin = z.infer<typeof signinSchema>;
export type SigninStep = (typeof SIGNIN_STEPS)[number];
