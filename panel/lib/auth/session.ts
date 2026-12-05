import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { query, queryOne } from "@/lib/db";

export const SESSION_COOKIE = "panel_session";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function createSession(
  userId: string,
  opts: { impersonatorId?: string; durationMs?: number } = {}
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (opts.durationMs ?? SESSION_DURATION_MS));
  await query("insert into sessions (id, user_id, expires_at, impersonator_id) values ($1, $2, $3, $4)", [
    token,
    userId,
    expiresAt,
    opts.impersonatorId ?? null,
  ]);
  return { token, expiresAt };
}

export async function destroySession(token: string): Promise<void> {
  await query("delete from sessions where id = $1", [token]);
}

export interface SessionRecord {
  userId: string;
  expiresAt: Date;
  /** Admin que entró al perfil de esta persona (null en una sesión normal). */
  impersonatorId: string | null;
}

export async function getSession(token: string): Promise<SessionRecord | null> {
  const row = await queryOne<{ user_id: string; expires_at: Date | string; impersonator_id: string | null }>(
    "select user_id, expires_at, impersonator_id from sessions where id = $1 and expires_at > now()",
    [token]
  );
  // La base devuelve las fechas como texto (ver lib/db): se pasa a Date para las cookies.
  return row ? { userId: row.user_id, expiresAt: new Date(row.expires_at), impersonatorId: row.impersonator_id } : null;
}

export async function getUserIdForSession(token: string): Promise<string | null> {
  return (await getSession(token))?.userId ?? null;
}

/**
 * Invalida todas las sesiones de un usuario, salvo (opcionalmente) una. Se
 * usa al resetear una contraseña -- si quien resetea es el propio usuario
 * (cambio de contraseña voluntario), pasale su propio token actual en
 * `exceptToken` para no desloguearlo a mitad de la tarea.
 */
export async function deleteOtherSessionsForUser(
  userId: string,
  exceptToken?: string
): Promise<void> {
  if (exceptToken) {
    await query("delete from sessions where user_id = $1 and id != $2", [userId, exceptToken]);
  } else {
    await query("delete from sessions where user_id = $1", [userId]);
  }
}
