import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifyJwt } from "@/lib/jwt";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/health",
  "/api/edge/ingest",
  "/api/edge/command",
];

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/trace/") ||
    pathname.startsWith("/api/trace/") ||
    pathname === "/api/blockchain/tamper-test"
  ) {
    return withSecurityHeaders(NextResponse.next());
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifyJwt(token) : null;

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return withSecurityHeaders(
        NextResponse.json(
          { error: "Chưa đăng nhập hoặc phiên SCADA đã hết hạn." },
          { status: 401 }
        )
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return withSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  // OT Control RBAC Guard: VIEWER cannot mutate OT control, rules, alarms, MES, EMS tariff, shifts, or CMMS
  const isControlMutation =
    pathname.startsWith("/api/control/") ||
    ((pathname.startsWith("/api/rules") ||
      pathname.startsWith("/api/alarms") ||
      pathname.startsWith("/api/mes") ||
      pathname.startsWith("/api/cmms") ||
      pathname.startsWith("/api/shifts") ||
      pathname.startsWith("/api/ems")) &&
      request.method !== "GET");

  if (isControlMutation && (session.role === "VIEWER" || session.role === "SAFETY_AUDITOR")) {
    return withSecurityHeaders(
      NextResponse.json(
        {
          error:
            `Từ chối truy cập OT: Vai trò ${session.role} không được phép gửi lệnh điều khiển xuống thiết bị hoặc thay đổi vận hành dây chuyền.`,
        },
        { status: 403 }
      )
    );
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
