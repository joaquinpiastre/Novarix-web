"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { destroySession, SESSION_COOKIE } from "@/lib/auth/session";
import { stopImpersonation } from "@/lib/auth/impersonation";

export async function signOut() {
  // Dentro del perfil de otra persona, "Salir" vuelve a la cuenta del admin.
  const stopped = await stopImpersonation();
  if (stopped === "restored") redirect("/admin/users");
  if (stopped === "logged_out") redirect("/login");

  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) await destroySession(token);
  cookies().delete(SESSION_COOKIE);
  redirect("/login");
}

/** Salir del perfil de otra persona y volver a la cuenta propia del admin. */
export async function returnToMyAccount() {
  const stopped = await stopImpersonation();
  redirect(stopped === "logged_out" ? "/login" : stopped === "restored" ? "/admin/users" : "/dashboard");
}
