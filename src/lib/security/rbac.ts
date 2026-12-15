import { z } from "zod";

export const BACK_OFFICE_ROLES = [
  "admin",
  "reviewer",
  "finance_operator",
  "ethics_reviewer",
] as const;

export const APP_ROLES = [
  "user",
  ...BACK_OFFICE_ROLES,
] as const;

export type BackOfficeRole = (typeof BACK_OFFICE_ROLES)[number];
export type AppRole = (typeof APP_ROLES)[number];

export const adminRoleSchema = z.enum(BACK_OFFICE_ROLES);

export function isBackOfficeRole(role: string): role is BackOfficeRole {
  return (BACK_OFFICE_ROLES as readonly string[]).includes(role);
}

export function hasRole(userRoles: readonly string[], required: string): boolean {
  return userRoles.includes(required);
}

export function hasAnyRole(
  userRoles: readonly string[],
  required: readonly string[],
): boolean {
  return required.some((role) => userRoles.includes(role));
}
