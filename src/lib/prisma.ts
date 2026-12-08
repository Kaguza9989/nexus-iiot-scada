import fs from "fs";
import os from "os";
import path from "path";
import { PrismaClient } from "@prisma/client";

function isWritableDir(dirPath: string): boolean {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function findSeedTemplate(): string | null {
  const candidates = [
    path.join(process.cwd(), "prisma", "seed-template.db"),
    path.join(process.cwd(), "prisma", "dev.db"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolve database connection URL cleanly across local Windows/macOS,
 * Docker writable `/app/data`, serverless read-only `/tmp` (Vercel/AWS Lambda),
 * and managed PostgreSQL/LibSQL URLs.
 */
function resolveDatabaseUrl(): string | undefined {
  const envUrl = process.env.DATABASE_URL?.trim();
  if (
    envUrl &&
    (envUrl.startsWith("postgresql://") ||
      envUrl.startsWith("postgres://") ||
      envUrl.startsWith("mysql://") ||
      envUrl.startsWith("libsql://") ||
      envUrl.startsWith("prisma://"))
  ) {
    return envUrl;
  }

  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT ||
      process.env.NETLIFY
  );

  // Use /tmp/nexus.db when running in read-only serverless runtimes or when prisma dir is read-only
  const localPrismaDir = path.join(process.cwd(), "prisma");
  const canWriteLocalPrisma = isWritableDir(localPrismaDir);

  if (envUrl && envUrl.startsWith("file:")) {
    const rawFilePath = envUrl.slice("file:".length);
    const resolvedFilePath = path.isAbsolute(rawFilePath)
      ? rawFilePath
      : path.resolve(localPrismaDir, rawFilePath);

    if (!isServerless && isWritableDir(path.dirname(resolvedFilePath))) {
      if (!fs.existsSync(resolvedFilePath)) {
        const seedTemplate = findSeedTemplate();
        if (seedTemplate && seedTemplate !== resolvedFilePath) {
          try {
            fs.copyFileSync(seedTemplate, resolvedFilePath);
          } catch {
            // ignore and allow standard SQLite initialization
          }
        }
      }
      return envUrl;
    }
  } else if (!isServerless && canWriteLocalPrisma) {
    return envUrl;
  }

  // Serverless / read-only filesystem fallback -> copy pre-seeded DB into os.tmpdir()/nexus.db
  const tmpDbPath = path.join(os.tmpdir(), "nexus.db");
  if (!fs.existsSync(tmpDbPath)) {
    const seedTemplate = findSeedTemplate();
    if (seedTemplate) {
      try {
        fs.copyFileSync(seedTemplate, tmpDbPath);
      } catch {
        // fallback cleanly
      }
    }
  }

  const tmpUrl = `file:${tmpDbPath.replace(/\\/g, "/")}`;
  process.env.DATABASE_URL = tmpUrl;
  return tmpUrl;
}

const resolvedDatabaseUrl = resolveDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedDatabaseUrl
      ? { datasources: { db: { url: resolvedDatabaseUrl } } }
      : {}),
    log: ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
