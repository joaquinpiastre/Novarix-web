import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { queryOne } from "@/lib/db";
import { SESSION_COOKIE, getSession } from "@/lib/auth/session";

// Mismo nombre que RETURN_COOKIE en lib/auth/impersonation.ts (no se importa
// de ahi para no arrastrar server actions a cada pagina).
const RETURN_COOKIE = "panel_admin_return";
import type { Profile } from "@/lib/types/domain";

export interface Impersonator {
  id: string;
  full_name: string;
}

export interface SessionProfile {
  userId: string;
  profile: Profile;
  /** Si un admin entró al perfil de esta persona: quién es (para el aviso y para volver). */
  impersonator: Impersonator | null;
}

export async function getSessionProfile(): Promise<SessionProfile> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");

  const session = await getSession(token);
  if (!session) {
    // Si era la sesion prestada de un admin, vuelve a la suya; si no, al
    // login (con ?expired=1 para que el middleware no lo rebote a /dashboard
    // por la cookie vieja).
    redirect(cookies().get(RETURN_COOKIE)?.value ? "/api/auth/return" : "/login?expired=1");
  }
  const userId = session.userId;

  const profile = await queryOne<Profile>(
    "select id, email, full_name, role, created_at, must_change_password, totp_enabled, client_id, email_notifications from profiles where id = $1",
    [userId]
  );
  if (!profile) redirect("/login");

  const impersonator = session.impersonatorId
    ? await queryOne<Impersonator>("select id, full_name from profiles where id = $1", [session.impersonatorId])
    : null;

  return { userId, profile, impersonator };
}

export async function requireAdmin(): Promise<SessionProfile> {
  const session = await getSessionProfile();
  if (session.profile.role !== "admin") redirect("/dashboard");
  return session;
}
