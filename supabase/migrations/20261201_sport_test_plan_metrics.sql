-- Три плана 1/4/12 недель (1.12): отдельный счёт по планам — оплаты, отмены в первом периоде, возвраты и чарджбэки.
-- План пишет вебхук Paddle (sport_test_orders.provider_payload.plan по id цены) и сервер подписки (sport_test_subscriptions.quiz.plan).
-- Возврат и чарджбэк: provider_payload.revoked = 'refund' | 'chargeback'. Только чтение, ничего не меняет.
create or replace view public.sport_test_plan_metrics as
with o as (
  select order_ref, mode, currency, amount, paid_at, status,
         coalesce(provider_payload->>'plan', case when (provider_payload->>'once')::boolean then 'once' else 'sub30' end) as plan,
         provider_payload->>'revoked' as revoked
  from public.sport_test_orders
  where provider = 'paddle' and paid_at is not null
), s as (
  select order_ref, status, started_at, cancelled_at, period_days
  from public.sport_test_subscriptions
)
select o.mode, o.plan, o.currency,
       count(*) as paid,
       sum(o.amount) as revenue_first,
       count(*) filter (where s.cancelled_at is not null and s.cancelled_at < s.started_at + make_interval(days => s.period_days)) as cancelled_first_period,
       count(*) filter (where o.revoked = 'refund') as refunds,
       count(*) filter (where o.revoked = 'chargeback') as chargebacks
from o left join s using (order_ref)
group by 1, 2, 3;

revoke all on public.sport_test_plan_metrics from anon, authenticated;
