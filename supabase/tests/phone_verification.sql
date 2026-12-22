-- Database tests for the phone check. Runs in a transaction and rolls back.
begin;

do $$
declare
  r jsonb;
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  i int;
begin
  -- A code is recorded; asking again at once reuses it for the same customer only
  r := start_phone_verification(a, '+60129980001', 'right', 'ip1');
  assert (r->>'ok')::boolean and not (r->>'reused')::boolean, r::text;
  r := start_phone_verification(b, '+60129980001', 'other', 'ip1');
  assert (r->>'reused')::boolean and (r->>'id')::uuid = a, 'same code reused: ' || r::text;
  r := start_phone_verification(b, '+60129980001', 'other', 'ip2');
  assert not (r->>'ok')::boolean and (r->>'retry_seconds')::int between 1 and 60, 'cooldown: ' || r::text;

  -- Wrong, wrong phone, right, then used up
  assert check_phone_verification(a, '+60129980001', 'nope', 't') = 'wrong';
  assert check_phone_verification(a, '+60129980009', 'right', 't') = 'expired', 'other phone';
  assert check_phone_verification(a, '+60129980001', 'right', 'tok') = 'ok';
  assert (select token_hash = 'tok' and verified_at is not null from phone_verification where id = a);
  assert check_phone_verification(a, '+60129980001', 'right', 't2') = 'expired', 'a code works once';

  -- Five wrong tries use the code up, even if the sixth is right
  perform start_phone_verification(b, '+60129980002', 'right', 'ip1');
  for i in 1..4 loop
    assert check_phone_verification(b, '+60129980002', 'nope', 't') = 'wrong';
  end loop;
  assert check_phone_verification(b, '+60129980002', 'nope', 't') = 'expired';
  assert check_phone_verification(b, '+60129980002', 'right', 't') = 'expired', 'locked after 5';

  -- Old codes stop working
  b := gen_random_uuid();
  perform start_phone_verification(b, '+60129980003', 'right', 'ip1');
  update phone_verification set expires_at = now() where id = b;
  assert check_phone_verification(b, '+60129980003', 'right', 't') = 'expired', 'too old';

  -- Five texts an hour per phone
  insert into phone_verification (id, phone_e164, code_hash, ip_hash, expires_at, created_at)
  select gen_random_uuid(), '+60129980004', 'x', 'ip' || n, now(), now() - interval '10 minutes' from generate_series(1, 4) n;
  assert (start_phone_verification(gen_random_uuid(), '+60129980004', 'x', 'ip9')->>'ok')::boolean, 'fifth is fine';
  update phone_verification set created_at = now() - interval '5 minutes' where phone_e164 = '+60129980004';
  assert not (start_phone_verification(gen_random_uuid(), '+60129980004', 'x', 'ip9')->>'ok')::boolean, 'sixth is refused';

  -- Thirty an hour per address
  insert into phone_verification (id, phone_e164, code_hash, ip_hash, expires_at)
  select gen_random_uuid(), '+6012997' || lpad(n::text, 4, '0'), 'x', 'busy', now() from generate_series(1, 30) n;
  assert not (start_phone_verification(gen_random_uuid(), '+60129980005', 'x', 'busy')->>'ok')::boolean, 'address limit';
  assert (start_phone_verification(gen_random_uuid(), '+60129980005', 'x', 'quiet')->>'ok')::boolean;

  -- Old rows are cleared
  update phone_verification set created_at = now() - interval '32 days' where id = a;
  perform start_phone_verification(gen_random_uuid(), '+60129980006', 'x', 'quiet');
  assert not exists (select 1 from phone_verification where id = a), 'month-old rows are deleted';

  -- Only the server may use it
  assert not has_function_privilege('anon', 'start_phone_verification(uuid,text,text,text)', 'execute');
  assert not has_function_privilege('authenticated', 'check_phone_verification(uuid,text,text,text)', 'execute');
  assert has_table_privilege('service_role', 'phone_verification', 'select');

  raise notice 'All phone verification tests passed';
end $$;

rollback;
