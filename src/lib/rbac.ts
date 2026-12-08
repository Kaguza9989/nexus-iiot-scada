import { NextResponse } from "next/server";
import { getSession, type SessionPayload, type UserRole } from "./auth";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("Chưa xác thực phiên vận hành SCADA.", 401);
  }
  return session;
}

export async function requireRoles(allowedRoles: UserRole[]): Promise<SessionPayload> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.role)) {
    throw new AuthError(
      "Tài khoản VIEWER chỉ có quyền giám sát. Cần quyền Kỹ sư Điều khiển hoặc Giám đốc Nhà máy để thực thi lệnh OT.",
      403
    );
  }
  return session;
}

export function handleApiError(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Error && error.message.startsWith("NOT_FOUND:")) {
    return NextResponse.json(
      { error: error.message.replace("NOT_FOUND:", "").trim() },
      { status: 404 }
    );
  }
  if (error instanceof Error && error.message.startsWith("BAD_REQUEST:")) {
    return NextResponse.json(
      { error: error.message.replace("BAD_REQUEST:", "").trim() },
      { status: 400 }
    );
  }
  console.error("[NEXUS_API_ERROR]", error);
  return NextResponse.json(
    { error: "Lỗi máy chủ điều khiển SCADA. Vui lòng thử lại." },
    { status: 500 }
  );
}
