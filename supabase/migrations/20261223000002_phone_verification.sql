-- Phone check at checkout: a 6-digit code by SMS. Additive; unused until PHONE_VERIFICATION=on.
-- Codes and tokens are stored only as hashes. Rows are cleared on their own after a month.

create table public.phone_verification (
  id uuid primary key,
  phone_e164 text not null,
  code_hash text not null,
  ip_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  verified_at timestamptz,
  token_hash text,               -- proof kept in the customer's browser cookie once verified
  created_at timestamptz not null default now()
);
create index phone_verification_phone_idx on public.phone_verification (phone_e164, created_at desc);
create index phone_verification_created_idx on public.phone_verification (created_at);
alter table public.phone_verification enable row level security;
grant select, insert, update, delete on public.phone_verification to service_role;

-- ---------------------------------------------------------------------------
-- start_phone_verification: records a new code, within limits that keep strangers from
-- running up the SMS bill: one text a minute and 5 an hour per phone, 30 an hour per
-- internet address (mobile networks share addresses), 300 an hour in all.
-- Returns {ok:true, id, reused, resend_seconds} or {ok:false, retry_seconds}.
-- reused = a code was texted moments ago to the same customer; do not text again.
-- ---------------------------------------------------------------------------
create or replace function public.start_phone_verification(
  p_id uuid, p_phone text, p_code_hash text, p_ip_hash text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_last public.phone_verification%rowtype;
  v_wait int;
begin
  -- One at a time, so simultaneous requests cannot slip past the limits.
  perform pg_advisory_xact_lock(hashtext('start_phone_verification'));

  delete from public.phone_verification where created_at < now() - interval '31 days';

  select * into v_last from public.phone_verification
   where phone_e164 = p_phone order by created_at desc limit 1;
  if found and v_last.verified_at is null and v_last.created_at > now() - interval '60 seconds' then
    v_wait := ceil(extract(epoch from v_last.created_at + interval '60 seconds' - now()))::int;
    if v_last.ip_hash = p_ip_hash and v_last.attempts < 5 then
      return jsonb_build_object('ok', true, 'id', v_last.id, 'reused', true, 'resend_seconds', v_wait);
    end if;
    return jsonb_build_object('ok', false, 'retry_seconds', v_wait);
  end if;

  if (select count(*) from public.phone_verification
       where phone_e164 = p_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.phone_verification
          where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 30
     or (select count(*) from public.phone_verification
          where created_at > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'retry_seconds', 3600);
  end if;

  insert into public.phone_verification (id, phone_e164, code_hash, ip_hash, expires_at)
  values (p_id, p_phone, p_code_hash, p_ip_hash, now() + interval '10 minutes');
  return jsonb_build_object('ok', true, 'id', p_id, 'reused', false, 'resend_seconds', 60);
end $$;

-- ---------------------------------------------------------------------------
-- check_phone_verification: 5 tries per code. Every try is counted, right or wrong.
-- Returns 'ok', 'wrong' or 'expired' (too old, used up, already used or unknown).
-- ---------------------------------------------------------------------------
create or replace function public.check_phone_verification(
  p_id uuid, p_phone text, p_code_hash text, p_token_hash text
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v public.phone_verification%rowtype;
begin
  select * into v from public.phone_verification where id = p_id and phone_e164 = p_phone for update;
  if not found or v.verified_at is not null or v.expires_at <= now() or v.attempts >= 5 then
    return 'expired';
  end if;
  if v.code_hash <> p_code_hash then
    update public.phone_verification set attempts = attempts + 1 where id = p_id;
    return case when v.attempts + 1 >= 5 then 'expired' else 'wrong' end;
  end if;
  update public.phone_verification
     set attempts = attempts + 1, verified_at = now(), token_hash = p_token_hash
   where id = p_id;
  return 'ok';
end $$;

revoke execute on function public.start_phone_verification(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.check_phone_verification(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.start_phone_verification(uuid, text, text, text) to service_role;
grant execute on function public.check_phone_verification(uuid, text, text, text) to service_role;
