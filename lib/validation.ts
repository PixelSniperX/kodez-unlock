import { z } from "zod";

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "_next",
  "static",
  "public",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "login",
  "logout",
  "setup",
  "dashboard",
  "health",
]);

/**
 * Strips ASCII control characters while preserving clean text.
 */
export function sanitizeText(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

/**
 * Recursively detects MongoDB operator injection ($where, $gt, dotted keys).
 */
export function containsNoSqlOperators(input: unknown, depth = 0): boolean {
  if (depth > 8 || input === null || typeof input !== "object") {
    return false;
  }

  if (Array.isArray(input)) {
    return input.some((item) => containsNoSqlOperators(item, depth + 1));
  }

  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (key.startsWith("$") || key.includes(".")) {
      return true;
    }
    if (containsNoSqlOperators(val, depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly allows only HTTP and HTTPS URLs. Blocks javascript:, data:, file:, vbscript:, etc.
 */
export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    if (!parsed.hostname || parsed.hostname.length < 2) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .min(8, "URL is too short")
  .max(2048, "URL cannot exceed 2048 characters")
  .refine(isValidHttpUrl, {
    message: "Must be a valid HTTP or HTTPS URL (e.g., https://example.com)",
  });

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Slug must be at least 3 characters")
  .max(40, "Slug cannot exceed 40 characters")
  .regex(/^[a-z0-9_-]+$/, "Slug may only contain lowercase letters, numbers, hyphens, and underscores")
  .refine((s) => !RESERVED_SLUGS.has(s), {
    message: "This slug is reserved by the system",
  });

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid resource identifier");

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, "Username or email is required").max(120),
  password: z.string().min(6, "Password is required").max(128),
});

export const setupAdminSchema = z.object({
  setupSecret: z.string().trim().min(8, "Setup secret is required").max(256),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username cannot exceed 32 characters")
    .regex(/^[a-z0-9_.-]+$/, "Username can only contain letters, numbers, dots, hyphens, and underscores"),
  email: z.string().trim().toLowerCase().email("Valid email address is required").max(160),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128, "Password cannot exceed 128 characters")
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[a-z]/, "Password must include at least one lowercase letter")
    .regex(/[0-9]/, "Password must include at least one number"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: z
    .string()
    .min(10, "New password must be at least 10 characters")
    .max(128)
    .regex(/[A-Z]/, "New password must include at least one uppercase letter")
    .regex(/[a-z]/, "New password must include at least one lowercase letter")
    .regex(/[0-9]/, "New password must include at least one number"),
});

export const adCreateSchema = z.object({
  name: z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(2, "Advertisement name must be at least 2 characters").max(100)),
  url: safeHttpUrlSchema,
  status: z.enum(["active", "disabled"]).default("active"),
  isDefault: z.boolean().optional().default(false),
});

export const adUpdateSchema = z.object({
  name: z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(2, "Advertisement name must be at least 2 characters").max(100))
    .optional(),
  url: safeHttpUrlSchema.optional(),
  status: z.enum(["active", "disabled"]).optional(),
  isDefault: z.boolean().optional(),
});

export const linkCreateSchema = z.object({
  title: z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(2, "Content title must be at least 2 characters").max(140)),
  adId: objectIdSchema,
  destinationUrl: safeHttpUrlSchema,
  slug: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v?.toLowerCase()))
    .pipe(slugSchema.optional()),
  timerDuration: z.coerce
    .number()
    .int("Timer must be a whole number of seconds")
    .min(5, "Minimum timer duration is 5 seconds")
    .max(300, "Maximum timer duration is 300 seconds")
    .default(30),
  status: z.enum(["active", "disabled"]).default("active"),
});

export const linkUpdateSchema = z.object({
  title: z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(2, "Content title must be at least 2 characters").max(140))
    .optional(),
  adId: objectIdSchema.optional(),
  destinationUrl: safeHttpUrlSchema.optional(),
  slug: slugSchema.optional(),
  timerDuration: z.coerce
    .number()
    .int()
    .min(5, "Minimum timer duration is 5 seconds")
    .max(300, "Maximum timer duration is 300 seconds")
    .optional(),
  status: z.enum(["active", "disabled"]).optional(),
});

export const accessRequestSchema = z.object({
  sessionToken: z.string().trim().min(16).max(256).optional(),
});
