/**
 * Append-only audit log. Writes one row to public.audit_log through the Supabase REST API with
 * the service role key. Works in route handlers and in middleware (uses fetch only).
 *
 * Best effort by design: a failure to log must never break the request, so errors are swallowed.
 * Never put passwords, tokens or request bodies in `detail`.
 */
export interface AuditEvent {
  action: string;               // e.g. 'api_request', 'access_denied'
  actorId?: string | null;      // auth.users id
  actorRole?: string | null;
  entity?: string | null;       // e.g. the route path
  entityId?: string | null;
  detail?: Record<string, unknown>;
  ip?: string | null;
}

export async function logAudit(e: AuditEvent): Promise<void> {
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://acngdpcpxburkzqxjpbf.supabase.co').trim();
    if (!key) return;
    await fetch(`${url}/rest/v1/audit_log`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'Content-Profile': 'public',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        app: 'ops',
        action: e.action,
        actor_auth_id: e.actorId ?? null,
        actor_role: e.actorRole ?? null,
        entity: e.entity ?? null,
        entity_id: e.entityId ?? null,
        detail: e.detail ?? {},
        ip: e.ip ?? null,
      }),
    });
  } catch {
    /* never break the request because logging failed */
  }
}
