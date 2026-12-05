import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { destroySession, getSession, SESSION_COOKIE } from "@/lib/auth/session";
import { RETURN_COOKIE } from "@/lib/auth/impersonation";

export const dynamic = "force-dynamic";

/**
 * Venció la sesión prestada (un admin había entrado al perfil de otra
 * persona): se vuelve a la sesión del admin si sigue vigente; si no, al login.
 */
export async function GET(req: NextRequest) {
  const jar = cookies();
  const current = jar.get(SESSION_COOKIE)?.value;
  const returnToken = jar.get(RETURN_COOKIE)?.value;
  jar.delete(RETURN_COOKIE);

  const currentSession = current ? await getSession(current) : null;
  if (current && currentSession?.impersonatorId) await destroySession(current);

  const admin = returnToken ? await getSession(returnToken) : null;
  if (returnToken && admin && !admin.impersonatorId && (!currentSession || currentSession.impersonatorId === admin.userId)) {
    jar.set(SESSION_COOKIE, returnToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: admin.expiresAt,
    });
    return NextResponse.redirect(new URL("/admin/users", req.url));
  }
  if (current && (!currentSession || currentSession.impersonatorId)) jar.delete(SESSION_COOKIE);
  return NextResponse.redirect(new URL("/login", req.url));
}
