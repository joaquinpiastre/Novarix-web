"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePermission } from "@/lib/auth/requirePermission";
import { recordAudit } from "@/lib/audit/log";
import { getClientIp } from "@/lib/utils/request";

const STATUS = z.enum(["nuevo", "contactado", "cliente", "descartado"]);

export async function setLeadStatus(id: string, status: string): Promise<void> {
  const { userId } = await requirePermission("clients.manage");
  const parsedId = z.string().uuid().safeParse(id);
  const parsedStatus = STATUS.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) return;
  await query("update web_leads set status = $2, updated_at = now() where id = $1", [parsedId.data, parsedStatus.data]);
  await recordAudit({ actorId: userId, action: "web_leads.status", entityType: "web_lead", entityId: parsedId.data, after: { status: parsedStatus.data }, ip: getClientIp() });
  revalidatePath("/consultas");
}
