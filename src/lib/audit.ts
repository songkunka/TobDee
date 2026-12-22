import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/env';
import { sanitizeForAudit } from '@/lib/security/pii';

export interface AuditEventInput {
  actorId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: 'success' | 'denied' | 'failed';
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Server-side audit logger. Never stores PII or secrets, and never throws
 * if SUPABASE_SERVICE_ROLE_KEY is not configured in local dev.
 */
export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const admin = createSupabaseAdminClient();
    if (!admin) return;

    await admin.from('audit_logs').insert({
      actor_id: input.actorId ?? null,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId ?? null,
      outcome: input.outcome,
      metadata_json: sanitizeForAudit(input.metadata ?? {}),
    });
  } catch {
    // Audit logging failure must not crash user flows in Phase 1,
    // though production monitoring should watch service-role write errors.
  }
}
