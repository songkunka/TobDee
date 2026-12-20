-- Optional future operator review ONLY. Not run during 7.3.
-- Only catalog metadata. Do not share results containing internal policy details.
begin read only;
set local statement_timeout='15s';
select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,a.attname,
  format_type(a.atttypid,a.atttypmod) as typ,a.attnotnull,a.atthasdef
from pg_class c join pg_namespace n on n.oid=c.relnamespace
join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
where n.nspname in ('public','identity_vault') and c.relkind in ('r','p')
order by 1,2,a.attnum;
select conrelid::regclass,conname,contype,convalidated,pg_get_constraintdef(oid)
from pg_constraint where connamespace in (select oid from pg_namespace where nspname in ('public','identity_vault'))
order by 1,2;
select i.indexrelid::regclass,i.indisvalid,i.indisready,pg_get_indexdef(i.indexrelid)
from pg_index i join pg_class c on i.indrelid=c.oid join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','identity_vault') order by 1;
select t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) from pg_trigger t
join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
where not t.tgisinternal and n.nspname in ('public','identity_vault') order by 1;
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),p.prosecdef,
  has_function_privilege('anon',p.oid,'execute') as anon_exec,
  has_function_privilege('authenticated',p.oid,'execute') as member_exec,
  has_function_privilege('service_role',p.oid,'execute') as service_exec
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','identity_vault') order by 1,2;
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies
where schemaname in ('public','identity_vault','storage') order by 1,2,3;
select table_schema,table_name,grantee,privilege_type from information_schema.table_privileges
where table_schema in ('public','identity_vault','storage') and grantee in ('anon','authenticated','service_role','PUBLIC')
order by 1,2,3,4;
rollback;
