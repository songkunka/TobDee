-- TobDee (ตอบดี) — Step 7 Double-Entry Reward Ledger, Project Wallets,
-- Sandbox Payouts & 3-Tier PDPA Erasure Execution Migration.

-- ============================================================================
-- 1. DOUBLE-ENTRY LEDGER TABLES (INTEGER SATANG ONLY)
-- ============================================================================
create table if not exists public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  account_type text not null check (account_type in (
    'external_clearing',
    'project_available',
    'project_reserved',
    'respondent_available',
    'platform_revenue',
    'withdrawal_pending',
    'fee_revenue'
  )),
  owner_type text not null check (owner_type in ('platform', 'project', 'user', 'external')),
  owner_id text not null,
  currency text not null default 'THB' check (currency = 'THB'),
  created_at timestamptz not null default now(),
  unique (account_type, owner_type, owner_id, currency)
);

create table if not exists public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  tx_type text not null check (tx_type in (
    'PROJECT_TOPUP',
    'PROJECT_RESERVE',
    'REWARD_SETTLED',
    'RESERVE_RELEASED',
    'WITHDRAWAL_REQUESTED',
    'WITHDRAWAL_COMPLETED',
    'WITHDRAWAL_FAILED',
    'REFUND'
  )),
  reference_type text not null,
  reference_id text not null,
  mode text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  created_by uuid null references auth.users (id) on delete set null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.ledger_transactions (id) on delete restrict,
  account_id uuid not null references public.ledger_accounts (id) on delete restrict,
  direction text not null check (direction in ('DEBIT', 'CREDIT')),
  amount_satang bigint not null check (amount_satang > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_ledger_entries_account_id
  on public.ledger_entries (account_id);

-- Enforce append-only immutability on ledger_entries.
create or replace function public.prevent_ledger_entry_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ledger_entries is append-only; UPDATE and DELETE are forbidden';
end;
$$;

drop trigger if exists trg_ledger_entries_immutable on public.ledger_entries;
create trigger trg_ledger_entries_immutable
  before update or delete on public.ledger_entries
  for each row execute function public.prevent_ledger_entry_mutation();

-- ============================================================================
-- 2. PROJECT WALLETS, PAYMENT TRANSACTIONS & WITHDRAWALS
-- ============================================================================
create table if not exists public.project_wallets (
  project_id uuid primary key references public.research_projects (id) on delete restrict,
  available_satang bigint not null default 0 check (available_satang >= 0),
  reserved_satang bigint not null default 0 check (reserved_satang >= 0),
  currency text not null default 'THB' check (currency = 'THB'),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_ref text not null,
  idempotency_key text not null unique,
  amount_satang bigint not null check (amount_satang > 0),
  currency text not null default 'THB' check (currency = 'THB'),
  status text not null check (status in ('pending', 'succeeded', 'processing', 'completed', 'failed')),
  mode text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  created_at timestamptz not null default now()
);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  amount_satang bigint not null check (amount_satang > 0),
  fee_satang bigint not null default 0 check (fee_satang >= 0),
  status text not null default 'REQUESTED'
    check (status in ('REQUESTED', 'RISK_CHECK', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  idempotency_key text not null unique,
  payment_tx_id uuid null references public.payment_transactions (id) on delete set null,
  failure_reason text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 3. ATOMIC DOUBLE-ENTRY POSTING RPC
--    Accepts JSON array of entries:
--    [{ account_type, owner_type, owner_id, direction, amount_satang }]
-- ============================================================================
create or replace function public.post_double_entry_tx(
  p_idempotency_key text,
  p_tx_type text,
  p_reference_type text,
  p_reference_id text,
  p_mode text,
  p_created_by uuid,
  p_metadata_json jsonb,
  p_entries jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_tx_id uuid;
  v_tx_id uuid;
  v_debit_sum bigint := 0;
  v_credit_sum bigint := 0;
  v_entry jsonb;
  v_account_id uuid;
  v_balance bigint;
  v_delta bigint;
  v_project_id uuid;
begin
  -- Safe idempotent replay.
  select id into v_existing_tx_id
  from public.ledger_transactions
  where idempotency_key = p_idempotency_key;

  if found then
    return v_existing_tx_id;
  end if;

  if jsonb_array_length(p_entries) < 2 then
    raise exception 'ERR_VALIDATION_FAILED: double-entry tx requires at least 2 entries';
  end if;

  insert into public.ledger_transactions (
    idempotency_key,
    tx_type,
    reference_type,
    reference_id,
    mode,
    created_by,
    metadata_json
  ) values (
    p_idempotency_key,
    p_tx_type,
    p_reference_type,
    p_reference_id,
    p_mode,
    p_created_by,
    coalesce(p_metadata_json, '{}'::jsonb)
  )
  returning id into v_tx_id;

  for v_entry in select * from jsonb_array_elements(p_entries)
  loop
    insert into public.ledger_accounts (account_type, owner_type, owner_id, currency)
    values (
      v_entry->>'account_type',
      v_entry->>'owner_type',
      v_entry->>'owner_id',
      'THB'
    )
    on conflict (account_type, owner_type, owner_id, currency) do nothing;

    select id into v_account_id
    from public.ledger_accounts
    where account_type = v_entry->>'account_type'
      and owner_type = v_entry->>'owner_type'
      and owner_id = v_entry->>'owner_id'
      and currency = 'THB'
    for update;

    insert into public.ledger_entries (
      transaction_id,
      account_id,
      direction,
      amount_satang
    ) values (
      v_tx_id,
      v_account_id,
      v_entry->>'direction',
      (v_entry->>'amount_satang')::bigint
    );

    if v_entry->>'direction' = 'DEBIT' then
      v_debit_sum := v_debit_sum + (v_entry->>'amount_satang')::bigint;
    else
      v_credit_sum := v_credit_sum + (v_entry->>'amount_satang')::bigint;
    end if;

    -- Prevent negative balance on guarded user/project accounts.
    if (v_entry->>'account_type') in ('project_available', 'project_reserved', 'respondent_available') then
      select coalesce(sum(case when direction = 'CREDIT' then amount_satang else -amount_satang end), 0)
      into v_balance
      from public.ledger_entries
      where account_id = v_account_id;

      if v_balance < 0 then
        raise exception 'ERR_INSUFFICIENT_BALANCE: negative balance on %', (v_entry->>'account_type');
      end if;
    end if;

    -- Keep project_wallets cache synchronized inside the same ACID transaction.
    if (v_entry->>'owner_type') = 'project' and (v_entry->>'account_type') in ('project_available', 'project_reserved') then
      v_project_id := (v_entry->>'owner_id')::uuid;
      insert into public.project_wallets (project_id, available_satang, reserved_satang)
      values (v_project_id, 0, 0)
      on conflict (project_id) do nothing;

      v_delta := case
        when v_entry->>'direction' = 'CREDIT' then (v_entry->>'amount_satang')::bigint
        else -(v_entry->>'amount_satang')::bigint
      end;

      if v_entry->>'account_type' = 'project_available' then
        update public.project_wallets
        set available_satang = available_satang + v_delta,
            updated_at = now()
        where project_id = v_project_id;
      else
        update public.project_wallets
        set reserved_satang = reserved_satang + v_delta,
            updated_at = now()
        where project_id = v_project_id;
      end if;
    end if;
  end loop;

  if v_debit_sum <> v_credit_sum then
    raise exception 'ERR_UNBALANCED_LEDGER: debit (%) <> credit (%)', v_debit_sum, v_credit_sum;
  end if;

  return v_tx_id;
end;
$$;

revoke all on function public.post_double_entry_tx(text, text, text, text, text, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.post_double_entry_tx(text, text, text, text, text, uuid, jsonb, jsonb) to service_role;

-- ============================================================================
-- 4. PDPA 3-TIER ERASURE EXECUTION RPC
--    Tier 1: Erase identity_vault & PII profile fields
--    Tier 2: Permanently anonymize survey_responses (break pseudonym_id link)
--    Tier 3: Retain minimum financial ledger metadata with explicit retention_until
-- ============================================================================
create or replace function public.execute_pdpa_erasure(
  p_user_id uuid,
  p_request_id uuid,
  p_admin_id uuid,
  p_ledger_retention_years integer default 7
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pseudonym_id uuid;
begin
  select pseudonym_id into v_pseudonym_id
  from public.respondent_profiles
  where user_id = p_user_id
  for update;

  -- Tier 1: Identity Vault & PII removal.
  update identity_vault.user_identities
  set provider_reference_hash = null,
      duplicate_signal_hash = null,
      phone_verified_at = null,
      erased_at = now(),
      updated_at = now()
  where user_id = p_user_id;

  update identity_vault.payout_accounts
  set account_ref_masked = 'ERASED',
      erased_at = now(),
      updated_at = now()
  where user_id = p_user_id;

  -- Tier 2: Irreversibly anonymize research responses & consents.
  if v_pseudonym_id is not null then
    update public.survey_responses
    set pseudonym_id = null,
        data_identifiability_state = 'anonymized',
        updated_at = now()
    where pseudonym_id = v_pseudonym_id;

    update public.participant_consents
    set pseudonym_id = null
    where pseudonym_id = v_pseudonym_id;
  end if;

  update public.respondent_profiles
  set pseudonym_id = null,
      display_alias = null,
      birth_year = null,
      gender = null,
      region = null,
      province = null,
      education_level = null,
      occupations = '{}',
      income_range = null,
      interests = '{}',
      updated_at = now()
  where user_id = p_user_id;

  -- Tier 3: Mark erasure request complete with bounded ledger retention.
  update public.erasure_requests
  set status = 'PARTIALLY_RETAINED_LEGAL',
      identity_erased_at = now(),
      responses_anonymized_at = now(),
      ledger_retention_basis = 'statutory_accounting_and_tax_obligation',
      ledger_retention_until = now() + make_interval(years => p_ledger_retention_years),
      handled_by = p_admin_id,
      updated_at = now()
  where id = p_request_id;
end;
$$;

revoke all on function public.execute_pdpa_erasure(uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.execute_pdpa_erasure(uuid, uuid, uuid, integer) to service_role;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.ledger_accounts enable row level security;
alter table public.ledger_transactions enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.project_wallets enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.withdrawal_requests enable row level security;

create policy "owner_or_admin_reads_project_wallets"
  on public.project_wallets
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "user_or_admin_reads_withdrawals"
  on public.withdrawal_requests
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create policy "admin_only_reads_ledger_accounts"
  on public.ledger_accounts
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or (owner_type = 'user' and owner_id = auth.uid()::text)
    or (
      owner_type = 'project'
      and exists (
        select 1 from public.research_projects rp
        where rp.id::text = ledger_accounts.owner_id and rp.owner_id = auth.uid()
      )
    )
  );

create policy "admin_only_reads_ledger_transactions"
  on public.ledger_transactions
  for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin') or auth.uid() = created_by);

create policy "admin_only_reads_ledger_entries"
  on public.ledger_entries
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.ledger_accounts la
      where la.id = account_id
        and la.owner_type = 'user'
        and la.owner_id = auth.uid()::text
    )
  );

create policy "admin_only_reads_payment_transactions"
  on public.payment_transactions
  for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));
