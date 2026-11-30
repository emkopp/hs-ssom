// Keeps libraries within the site's Content Security Policy (set by CloudFront). Import
// this before anything validates data.
//
// Without "jitless", Zod tries to build code from text to validate faster. The policy
// forbids that, and the browser would report a violation.
import { z } from 'zod';

z.config({ jitless: true });
