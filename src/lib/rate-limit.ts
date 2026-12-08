import { NextResponse } from "next/server";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
let lastCleanup = Date.now();

function cleanupStaleBuckets(now: number, maxWindowMs: number) {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets.entries()) {
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (bucket.timestamps.length === 0) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number = 60,
  windowMs: number = 60_000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  cleanupStaleBuckets(now, windowMs);

  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

export function rateLimitResponse(retryAfterSec: number) {
  return NextResponse.json(
    {
      error: `Vượt giới hạn tần suất gửi lệnh OT. Vui lòng chờ ${retryAfterSec} giây.`,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
      },
    }
  );
}
