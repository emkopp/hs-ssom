// A person's own picture (docs/specs/023-account-and-navigation/contracts/pictures.md,
// ADR 0032): one small square JPEG with no hidden details, made in the browser.
import { z } from 'zod';

/** The largest copy that is kept. */
export const PROFILE_PICTURE_MAX_BYTES = 40 * 1024;
/** Its longest side, in pixels. It is square. */
export const PROFILE_PICTURE_MAX_SIDE = 256;
/** The largest request that sends one. */
export const PROFILE_PICTURE_BODY_MAX_BYTES = 56 * 1024;

/** A link that shows the picture for a few minutes. */
export const pictureSchema = z.strictObject({ url: z.string().min(1) });

/** The JPEG's bytes, in base64. */
export const savePictureSchema = z.strictObject({ jpeg: z.base64().min(1) });

export type Picture = z.infer<typeof pictureSchema>;
