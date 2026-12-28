// Documents in courses: what a teacher may add and what the service and the browser say to
// each other about it (docs/specs/005-course-management/contracts/api.md, research R3 and R4).
import { z } from 'zod';
import { FILE_TYPES, titleSchema } from './courses.ts';

/** The largest document a course accepts. */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;
/** How long a signed upload form or download link works. */
export const FILE_LINK_SECONDS = 300;
/** How long an upload that has not been added stays valid. */
export const UPLOAD_VALID_SECONDS = 60 * 60;

export type FileType = (typeof FILE_TYPES)[number];

/** The kind of document a file name claims to be. Its content is checked separately. */
export function fileTypeOf(fileName: string): FileType | undefined {
  const extension = /\.([A-Za-z0-9]+)$/.exec(fileName)?.[1]?.toLowerCase();
  return FILE_TYPES.find((type) => type === extension);
}

/** The name a download is offered as: the title, with the kind's extension. */
export function downloadName(title: string, type: FileType): string {
  const extension = `.${type}`;
  return title.toLowerCase().endsWith(extension) ? title : `${title}${extension}`;
}

/** What a teacher says before sending a file. The name is only used to tell its kind. */
export const uploadRequestSchema = z.strictObject({
  fileName: z
    .string()
    .min(1)
    .max(255)
    .refine((name) => !/[\p{Cc}\p{Surrogate}]/u.test(name), 'This holds text that is not valid.'),
  size: z.number().int().positive(),
});

/** A signed form for sending one file straight to storage. */
export const uploadFormSchema = z.strictObject({
  uploadId: z.guid(),
  url: z.string().min(1),
  fields: z.record(z.string(), z.string()),
});

export const addDocumentSchema = z.strictObject({
  uploadId: z.guid(),
  title: titleSchema,
});

export const createdDocumentSchema = z.strictObject({
  id: z.guid(),
  version: z.number().int().min(1),
});

export const LINK_USES = ['view', 'download'] as const;

export const documentLinkQuerySchema = z.strictObject({ as: z.enum(LINK_USES) });

export const documentLinkSchema = z.strictObject({ url: z.string().min(1) });

export type UploadRequest = z.infer<typeof uploadRequestSchema>;
export type UploadForm = z.infer<typeof uploadFormSchema>;
export type AddDocument = z.infer<typeof addDocumentSchema>;
export type LinkUse = (typeof LINK_USES)[number];
