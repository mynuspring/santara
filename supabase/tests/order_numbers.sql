-- Database tests for order numbers. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_today text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYMMDD');
  v_day date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  delete from order_no_counter;
  insert into order_no_counter values ('SNT', v_day - 1, 57);

  assert next_order_no('SNT') = 'SNT-' || v_today || '-0001', 'starts again each day';
  assert next_order_no('SNT') = 'SNT-' || v_today || '-0002', 'then counts up';
  assert next_order_no('TEST') = 'TEST-' || v_today || '-0001', 'test orders count separately';

  update order_no_counter set last_no = 9999 where prefix = 'SNT' and day = v_day;
  assert next_order_no('SNT') = 'SNT-' || v_today || '-10000', 'past 9999 it grows instead of repeating';

  assert not has_function_privilege('anon', 'next_order_no(text)', 'execute');
  assert not has_function_privilege('authenticated', 'next_order_no(text)', 'execute');
  raise notice 'All order number tests passed';
end $$;

rollback;
