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

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "nexus-scada-iiot-2026-ot-it-production-secret-key";
  return new TextEncoder().encode(secret);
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
