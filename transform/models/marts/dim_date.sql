with d as (select unnest(generate_series(date '2024-01-01', date '2027-03-31', interval 1 day))::date as date_day),
r as (select * from {{ ref('ramadan_calendar') }})
select
    d.date_day,
    year(d.date_day)                                  as year,
    quarter(d.date_day)                               as quarter,
    month(d.date_day)                                 as month,
    strftime(d.date_day, '%b')                        as month_name,
    date_trunc('month', d.date_day)::date             as month_start,
    date_trunc('week', d.date_day)::date              as week_start,
    isodow(d.date_day)                                as iso_weekday,
    strftime(d.date_day, '%a')                        as weekday_name,
    exists (select 1 from r where d.date_day >= r.ramadan_start and d.date_day < r.eid_al_fitr)                  as is_ramadan,
    exists (select 1 from r where d.date_day >= r.ramadan_start - 21 and d.date_day < r.ramadan_start)          as is_pre_ramadan
from d
