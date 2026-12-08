import { NextResponse, type NextRequest } from "next/server";
import {
  COOKIE_NAME,
  getClientIp,
  signJwt,
  verifyPassword,
  type SessionPayload,
  type UserRole,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 25, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Thông tin đăng nhập không hợp lệ." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase().trim() },
    });

    if (!user || !user.isActive) {
      await appendSignedAuditLog({
        actorEmail: parsed.data.email,
        action: "AUTH_LOGIN_FAILED",
        source: "OPERATOR_HMI",
        ipAddress: ip,
        severity: "WARN",
      });
      return NextResponse.json(
        { error: "Email hoặc mật khẩu vận hành không đúng." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      await appendSignedAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "AUTH_LOGIN_FAILED",
        source: "OPERATOR_HMI",
        ipAddress: ip,
        severity: "WARN",
      });
      return NextResponse.json(
        { error: "Email hoặc mật khẩu vận hành không đúng." },
        { status: 401 }
      );
    }

    const payload: SessionPayload = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as UserRole,
      department: user.department,
      badgeCode: user.badgeCode,
    };

    const token = await signJwt(payload);

    await appendSignedAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "AUTH_LOGIN_SUCCESS",
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: "INFO",
    });

    const isHttps =
      req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
      req.nextUrl.protocol === "https:";

    const response = NextResponse.json({ user: payload });
    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý đăng nhập." }, { status: 400 });
  }
}
