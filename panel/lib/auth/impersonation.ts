import "server-only";
import { cookies } from "next/headers";
import { queryOne } from "@/lib/db";
import { createSession, destroySession, getSession, SESSION_COOKIE } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";

// "Entrar al perfil" de otra persona del equipo (solo administradores).
//
// Se abre una sesión de esa persona marcada con impersonator_id, y la sesión
// propia del admin queda guardada en otra cookie para volver con un clic. La
// sesión prestada dura poco (2 horas) y el inicio y el final quedan en la
// auditoría. Nunca se puede entrar al perfil de otro admin ni de un cliente
// (los clientes tienen su propia vista previa del portal).

export const RETURN_COOKIE = "panel_admin_return";
const IMPERSONATION_MS = 2 * 60 * 60 * 1000;

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export class ImpersonationError extends Error {}

const ALLOWED_ROLES = new Set(["programmer", "marketing", "marketing_admin"]);

export function canImpersonate(actor: { id: string; role: string }, target: { id: string; role: string }): boolean {
  return actor.role === "admin" && actor.id !== target.id && ALLOWED_ROLES.has(target.role);
}

/** Abre la sesión de `targetId` y guarda la del admin para volver. */
export async function startImpersonation(admin: { id: string; role: string }, targetId: string): Promise<void> {
  const jar = cookies();
  const adminToken = jar.get(SESSION_COOKIE)?.value;
  const current = adminToken ? await getSession(adminToken) : null;
  if (!adminToken || !current || current.userId !== admin.id) throw new ImpersonationError("Tu sesión venció. Volvé a entrar.");
  if (current.impersonatorId) throw new ImpersonationError("Primero volvé a tu cuenta.");

  const target = await queryOne<{ id: string; role: string; full_name: string }>(
    "select id, role::text as role, full_name from profiles where id = $1",
    [targetId]
  );
  if (!target) throw new ImpersonationError("Ese usuario no existe.");
  if (!canImpersonate(admin, target)) throw new ImpersonationError("No podés entrar al perfil de ese usuario.");

  const { token, expiresAt } = await createSession(target.id, { impersonatorId: admin.id, durationMs: IMPERSONATION_MS });
  jar.set(RETURN_COOKIE, adminToken, { ...COOKIE_OPTS, expires: current.expiresAt });
  jar.set(SESSION_COOKIE, token, { ...COOKIE_OPTS, expires: expiresAt });

  await recordAudit({
    actorId: admin.id,
    action: "users.impersonate_start",
    entityType: "profile",
    entityId: target.id,
    after: { target: target.full_name },
    ip: getClientIp(),
  });
}

/**
 * Cierra la sesión prestada y vuelve a la del admin. Devuelve false si no
 * había una sesión prestada (o si la del admin ya venció: en ese caso queda
 * sin sesión y tiene que volver a entrar).
 */
export async function stopImpersonation(): Promise<"restored" | "logged_out" | "not_impersonating"> {
  const jar = cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const session = token ? await getSession(token) : null;
  if (!token || !session?.impersonatorId) return "not_impersonating";

  await destroySession(token);
  await recordAudit({
    actorId: session.impersonatorId,
    action: "users.impersonate_stop",
    entityType: "profile",
    entityId: session.userId,
    ip: getClientIp(),
  });

  const returnToken = jar.get(RETURN_COOKIE)?.value;
  jar.delete(RETURN_COOKIE);
  const admin = returnToken ? await getSession(returnToken) : null;
  if (!returnToken || !admin || admin.userId !== session.impersonatorId || admin.impersonatorId) {
    jar.delete(SESSION_COOKIE);
    return "logged_out";
  }
  jar.set(SESSION_COOKIE, returnToken, { ...COOKIE_OPTS, expires: admin.expiresAt });
  return "restored";
}
