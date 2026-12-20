# Public schema comparison

Observed via REST OpenAPI (service role, metadata only). Expected from the curated full platform + compatibility + unified columns. Order ignored.
Tokens: column:type, ! required, * primary key hint, > public FK hint. Auth FKs, defaults, CHECK, predicates, precision and grants require catalog verification.

| Table | Expected | Observed | Missing or changed | Extra or changed |
|---|---:|---:|---|---|
| admin_project_reviews | 7 | 7 | — | — |
| ai_review_decisions | 6 | 6 | — | — |
| ai_reviews | 14 | 14 | — | — |
| appeals | 10 | 10 | — | — |
| audit_logs | 13 | 13 | — | — |
| erasure_requests | 12 | 12 | — | — |
| ethics_assessments | 8 | 8 | — | — |
| ethics_documents | 15 | 15 | — | — |
| ethics_policies | 9 | 9 | — | — |
| ethics_reviews | 9 | 9 | — | — |
| identity_verifications | 9 | 9 | — | — |
| ledger_accounts | 6 | 6 | — | — |
| ledger_entries | 6 | 6 | — | — |
| ledger_transactions | 9 | 9 | — | — |
| participant_consents | 6 | 6 | — | — |
| payment_transactions | 9 | 9 | — | — |
| project_wallets | 5 | 5 | — | — |
| quality_flags | 11 | 11 | — | — |
| question_options | 5 | 5 | — | — |
| questions | 10 | 10 | — | — |
| quotas | 9 | 9 | — | — |
| research_projects | 17 | 17 | — | — |
| respondent_profiles | 24 | 24 | — | — |
| response_answers | 5 | 5 | — | — |
| survey_responses | 21 | 21 | — | — |
| survey_sections | 5 | 5 | — | — |
| survey_versions | 15 | 15 | — | — |
| surveys | 9 | 9 | — | — |
| system_configs | 7 | 7 | — | — |
| target_criteria | 4 | 4 | — | — |
| user_roles | 5 | 5 | — | — |
| users | 12 | 12 | — | — |
| withdrawal_requests | 10 | 10 | — | — |

## Function inventory

| Name | Expected argument names | REST metadata |
|---|---|---|
| has_role | required_role, target_user_id | names match |
| prevent_audit_log_mutation |  | not advertised |
| release_expired_quota_reservations |  | names match |
| reserve_quota_slot | p_attempt_number, p_pseudonym_id, p_quota_id, p_survey_id, p_survey_version_id | names match |
| prevent_ledger_entry_mutation |  | not advertised |
| post_double_entry_tx | p_created_by, p_entries, p_idempotency_key, p_metadata_json, p_mode, p_reference_id, p_reference_type, p_tx_type | names match |
| execute_pdpa_erasure | p_admin_id, p_ledger_retention_years, p_request_id, p_user_id | names match |
| sandbox_response | p_action, p_answers, p_consent, p_revision, p_survey, p_user, p_version | not advertised |
| save_survey_draft | p_base, p_draft, p_owner, p_project, p_updated | not advertised |
| lock_sandbox_draft | p_actor, p_project, p_updated, p_version | not advertised |
| configure_sandbox_survey | p_actor, p_criteria, p_label, p_project, p_reward, p_target, p_updated, p_version | not advertised |
| publish_sandbox_survey | p_actor, p_previous, p_project, p_required, p_status, p_updated, p_version | not advertised |

## Source inventory

| Source | Tables | CHECK | Indexes (explicit) | Triggers | Policies created |
|---|---|---:|---|---|---:|
| phase1_core | public.users, public.user_roles, public.respondent_profiles, public.profile_attributes, public.identity_verifications, public.audit_logs | 4 | idx_user_roles_user_id, idx_identity_verifications_user_id, idx_audit_logs_actor_created |  | 10 |
| 20261213000001_step1_foundation.sql | identity_vault.user_identities, identity_vault.payout_accounts, public.user_roles, public.respondent_profiles, public.researcher_profiles, public.system_configs, public.ethics_policies, public.audit_logs, public.erasure_requests | 10 |  | trg_audit_logs_immutable | 18 |
| 20261213000002_step4_researcher_core.sql | public.research_projects, public.surveys, public.survey_versions, public.survey_sections, public.questions, public.question_options, public.target_criteria, public.quotas, public.participant_consents, public.survey_responses | 22 | uq_single_survey_response, uq_survey_response_attempt, idx_survey_responses_expired_reservations |  | 10 |
| 20261213000003_step5_ai_ethics_gate.sql | public.ai_reviews, public.ai_review_decisions, public.ethics_assessments, public.ethics_documents, public.ethics_reviews, public.admin_project_reviews | 11 |  |  | 9 |
| 20261213000004_step6_quality_appeals.sql | public.response_answers, public.quality_flags, public.appeals | 6 |  |  | 7 |
| 20261213000005_step7_ledger_and_pdpa.sql | public.ledger_accounts, public.ledger_transactions, public.ledger_entries, public.project_wallets, public.payment_transactions, public.withdrawal_requests | 17 | idx_ledger_entries_account_id | trg_ledger_entries_immutable | 6 |
| 20261215000001_unified_account.sql |  | 1 |  |  | 1 |
| 20261220000101_sandbox_response.sql | identity_vault.sandbox_attempts | 0 |  | clean_trial | 0 |
| 20261220000201_save_survey_draft.sql |  | 0 |  |  | 0 |
| 20261220000301_sandbox_publication.sql |  | 0 |  |  | 4 |
| phase1_compat | public.users, public.identity_verifications | 4 |  |  | 5 |

## Phase 1 legacy fields compared by name only

- users — absent from REST: none. Additional in REST: has_seen_creator_onboarding
- user_roles — absent from REST: none. Additional in REST: granted_by
- respondent_profiles — absent from REST: none. Additional in REST: id, pseudonym_id, display_alias, onboarding_step, onboarding_completed_at, birth_year, age_confirmed_18_plus, age_verification_source, region, education_level, occupations, income_range, interests, profile_source, created_at
- profile_attributes — absent from REST: id, user_id, attribute_key, value_json, source, verification_status, updated_at. Additional in REST: none
- identity_verifications — absent from REST: none. Additional in REST: none
- audit_logs — absent from REST: none. Additional in REST: actor_role, entity_type, entity_id, before_json, after_json

## Policies in the proposed public schema (definitions in new.sql)

- user_roles / users_read_own_roles
- user_roles / only_admin_or_service_manages_roles
- respondent_profiles / respondent_reads_own_profile
- respondent_profiles / respondent_inserts_own_profile
- respondent_profiles / respondent_updates_own_profile
- system_configs / authenticated_reads_system_configs
- system_configs / only_admin_updates_system_configs
- ethics_policies / authenticated_reads_ethics_policies
- ethics_policies / only_admin_manages_ethics_policies
- audit_logs / admin_or_ethics_reads_audit_logs
- erasure_requests / user_reads_own_erasure_requests
- erasure_requests / user_creates_own_erasure_request
- erasure_requests / only_admin_updates_erasure_requests
- research_projects / owner_or_admin_projects
- surveys / owner_or_admin_surveys
- survey_versions / owner_or_admin_survey_versions
- survey_sections / owner_or_admin_sections
- questions / owner_or_admin_questions
- question_options / owner_or_admin_options
- target_criteria / owner_or_admin_target_criteria
- quotas / owner_or_admin_quotas
- participant_consents / respondent_or_admin_consents
- survey_responses / respondent_or_admin_responses
- ai_reviews / owner_or_reviewer_ai_reviews
- ai_review_decisions / owner_or_admin_ai_review_decisions
- ethics_assessments / owner_or_reviewer_ethics_assessments
- ethics_documents / owner_uploads_or_reviewer_reads_ethics_docs
- ethics_documents / owner_inserts_ethics_docs
- ethics_reviews / reviewer_or_owner_reads_ethics_reviews
- ethics_reviews / only_reviewer_inserts_ethics_reviews
- admin_project_reviews / owner_or_admin_reads_admin_project_reviews
- admin_project_reviews / only_admin_inserts_admin_project_reviews
- response_answers / respondent_or_admin_reads_answers
- quality_flags / admin_or_owner_reads_quality_flags
- quality_flags / researcher_or_admin_raises_quality_flag
- appeals / respondent_or_admin_reads_appeals
- appeals / respondent_creates_own_appeal
- appeals / only_admin_decides_appeals
- project_wallets / owner_or_admin_reads_project_wallets
- withdrawal_requests / user_or_admin_reads_withdrawals
- ledger_accounts / admin_only_reads_ledger_accounts
- ledger_transactions / admin_only_reads_ledger_transactions
- ledger_entries / admin_only_reads_ledger_entries
- payment_transactions / admin_only_reads_payment_transactions
- users / users_read_own_row
- users / users_insert_own_row
- users / users_update_own_row
- identity_verifications / users_read_own_identity_verifications
- research_projects / sandbox_project_insert
- research_projects / sandbox_project_update
- survey_versions / sandbox_version_insert
- ethics_documents / sandbox_document_insert
