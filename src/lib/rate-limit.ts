import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "./db";

/**
 * Counts one hit against `key` and reports whether it is still within `limit` hits per `windowSeconds`.
 * The counter lives in Postgres so every serverless instance shares it. Without a database
 * (local preview) it falls back to memory, which is fine for a single dev server.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (!db) return memoryLimit(key, limit, windowSeconds);
  const t = schema.rateLimits;
  const expired = sql`${t.windowStart} < now() - make_interval(secs => ${windowSeconds})`;
  const [row] = await db
    .insert(t)
    .values({ key, count: 1 })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${t.count} + 1 END`,
        windowStart: sql`CASE WHEN ${expired} THEN now() ELSE ${t.windowStart} END`,
      },
    })
    .returning({ count: t.count });
  return row.count <= limit;
}

const memory = new Map<string, { n: number; at: number }>();

function memoryLimit(key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  const hit = memory.get(key);
  const n = hit && now - hit.at < windowSeconds * 1000 ? hit.n + 1 : 1;
  memory.set(key, { n, at: n === 1 ? now : hit!.at });
  return n <= limit;
}

/** The visitor's IP as reported by Vercel's edge (which overwrites any client-sent value). */
export function ipFrom(h: Headers) {
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Same as ipFrom, for Server Actions and Server Components. */
export async function clientIp() {
  return ipFrom(await headers());
}
