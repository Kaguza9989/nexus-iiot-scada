import { SignJWT, jwtVerify } from "jose";

export const COOKIE_NAME = "nexus_scada_session";

export type UserRole =
  | "PLANT_DIRECTOR"
  | "CONTROL_ENGINEER"
  | "SAFETY_AUDITOR"
  | "VIEWER";

export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  badgeCode: string;
}

const globalForJwt = globalThis as unknown as {
  __nexusDevJwtSecret?: Uint8Array;
};

function getJwtSecretKey(): Uint8Array {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET environment variable must be configured with at least 16 characters in production."
    );
  }
  if (!globalForJwt.__nexusDevJwtSecret) {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    globalForJwt.__nexusDevJwtSecret = bytes;
    console.warn(
      "[NEXUS_AUTH] JWT_SECRET not set; using ephemeral development secret for this process."
    );
  }
  return globalForJwt.__nexusDevJwtSecret;
}

export async function signJwt(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecretKey());
}

export async function verifyJwt(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.userId || !payload.email || !payload.role) {
      return null;
    }
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      fullName: String(payload.fullName || ""),
      role: payload.role as UserRole,
      department: String(payload.department || "Vận hành Nhà máy"),
      badgeCode: String(payload.badgeCode || "NXS-001"),
    };
  } catch {
    return null;
  }
}
