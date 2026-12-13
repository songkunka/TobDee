import { z } from "zod";

export const APP_ROLES = [
  "respondent",
  "researcher",
  "admin",
  "ethics_reviewer",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

/**
 * Roles that users may self-assign during onboarding (Screen R3).
 * Privileged roles ('admin', 'ethics_reviewer') can NEVER be self-assigned.
 */
export const SELF_ASSIGNABLE_ROLES = ["respondent", "researcher"] as const;
export type SelfAssignableRole = (typeof SELF_ASSIGNABLE_ROLES)[number];

export const selfAssignRolesSchema = z.object({
  roles: z
    .array(z.enum(APP_ROLES))
    .min(1)
    .max(2)
    .transform((roles) => Array.from(new Set(roles))),
});

export function isSelfAssignableRole(role: AppRole): role is SelfAssignableRole {
  return (SELF_ASSIGNABLE_ROLES as readonly string[]).includes(role);
}

export function hasRole(userRoles: readonly AppRole[], required: AppRole): boolean {
  return userRoles.includes(required);
}

export function hasAnyRole(
  userRoles: readonly AppRole[],
  required: readonly AppRole[],
): boolean {
  return required.some((role) => userRoles.includes(role));
}

export function assertSelfAssignableRoles(roles: readonly AppRole[]): {
  allowed: boolean;
  disallowed: AppRole[];
} {
  const disallowed = roles.filter((role) => !isSelfAssignableRole(role));
  return {
    allowed: disallowed.length === 0,
    disallowed,
  };
}
