import { sanitizeForAudit } from "@/lib/security/pii";
import type { AppRole } from "@/lib/security/rbac";
import { createSupabaseAdminClient } from "@/lib/supabase/v1";

export interface AuditEventInput {
  actorId: string | null;
  actorRole: AppRole | "system";
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export function buildAuditRecord(input: AuditEventInput) {
  return {
    actor_id: input.actorId,
    actor_role: input.actorRole,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    before_json: input.before !== undefined ? sanitizeForAudit(input.before) : null,
    after_json: input.after !== undefined ? sanitizeForAudit(input.after) : null,
  };
}

export async function recordAuditLog(input: AuditEventInput): Promise<void> {
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return;
  }

  const record = buildAuditRecord(input);
  const { error } = await adminClient.from("audit_logs").insert(record);
  if (error) {
    throw new Error(`Failed to write audit log: ${error.message}`);
  }
}
