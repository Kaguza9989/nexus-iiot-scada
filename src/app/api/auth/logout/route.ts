import { NextResponse } from "next/server";
import { COOKIE_NAME, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  const session = await getSession();
  if (session) {
    await prisma.controlAuditLog.create({
      data: {
        actorId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: "AUTH_LOGOUT",
        source: "OPERATOR_HMI",
        severity: "INFO",
      },
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
