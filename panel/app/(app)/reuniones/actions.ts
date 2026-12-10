"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";

const STATUS = z.enum(["pendiente", "confirmada", "realizada", "cancelada"]);

export async function setMeetingStatus(id: string, status: string): Promise<{ ok: boolean; error?: string }> {
  const { userId } = await requirePermission("clients.manage");
  const parsedId = z.string().uuid().safeParse(id);
  const parsedStatus = STATUS.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) return { ok: false, error: "Datos inválidos." };
  try {
    await query("update meetings set status = $2, updated_at = now() where id = $1", [parsedId.data, parsedStatus.data]);
  } catch (err) {
    // Volver a activar una reunion cuyo horario ya tomo otra persona.
    if ((err as { code?: string }).code === "23505") return { ok: false, error: "Ese horario ya lo tiene otra reunión." };
    throw err;
  }
  await recordAudit({ actorId: userId, action: "meetings.status", entityType: "meeting", entityId: parsedId.data, after: { status: parsedStatus.data }, ip: getClientIp() });
  revalidatePath("/reuniones");
  return { ok: true };
}
