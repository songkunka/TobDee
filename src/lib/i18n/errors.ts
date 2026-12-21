export const ERROR_CODES = {
  UNAUTHENTICATED: "ERR_UNAUTHENTICATED",
  FORBIDDEN: "ERR_FORBIDDEN",
  VALIDATION_FAILED: "ERR_VALIDATION_FAILED",
  NOT_FOUND: "ERR_NOT_FOUND",
  CONFIG_NOT_CONFIGURED: "ERR_BACKEND_NOT_CONFIGURED",
  ROLE_NOT_SELF_ASSIGNABLE: "ERR_ROLE_NOT_SELF_ASSIGNABLE",
  AGE_BELOW_MINIMUM: "ERR_AGE_BELOW_MINIMUM",
  QUOTA_FULL: "ERR_QUOTA_FULL",
  DUPLICATE_RESPONSE: "ERR_DUPLICATE_RESPONSE",
  ETHICS_REVIEW_REQUIRED: "ERR_ETHICS_REVIEW_REQUIRED",
  RATE_LIMITED: "ERR_RATE_LIMITED",
  INTERNAL_ERROR: "ERR_INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const ERROR_MESSAGE_KEYS: Record<ErrorCode, string> = {
  ERR_UNAUTHENTICATED: "errors.unauthenticated",
  ERR_FORBIDDEN: "errors.forbidden",
  ERR_VALIDATION_FAILED: "errors.validation_failed",
  ERR_NOT_FOUND: "errors.not_found",
  ERR_BACKEND_NOT_CONFIGURED: "errors.backend_not_configured",
  ERR_ROLE_NOT_SELF_ASSIGNABLE: "errors.role_not_self_assignable",
  ERR_AGE_BELOW_MINIMUM: "errors.age_below_minimum",
  ERR_QUOTA_FULL: "errors.quota_full",
  ERR_DUPLICATE_RESPONSE: "errors.duplicate_response",
  ERR_ETHICS_REVIEW_REQUIRED: "errors.ethics_review_required",
  ERR_RATE_LIMITED: "errors.rate_limited",
  ERR_INTERNAL_ERROR: "errors.internal_error",
};
