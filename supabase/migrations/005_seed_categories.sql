-- =============================================================================
-- 005_seed_categories.sql
-- System default categories. user_id is null and is_default is true, so RLS
-- makes them readable by every authenticated user and writable by nobody.
-- Idempotent: safe to re-run.
-- =============================================================================

insert into public.categories (name, type, color, icon, is_default)
select v.name, v.type::public.category_type, v.color, v.icon, true
from (
  values
    -- Expense
    ('Food',           'expense', '#F97316', 'utensils'),
    ('Shopping',       'expense', '#EC4899', 'shopping-bag'),
    ('Transportation', 'expense', '#3B82F6', 'car'),
    ('Bills',          'expense', '#8B5CF6', 'receipt'),
    ('Entertainment',  'expense', '#F43F5E', 'film'),
    ('Health',         'expense', '#10B981', 'heart-pulse'),
    ('Education',      'expense', '#06B6D4', 'graduation-cap'),
    ('Travel',         'expense', '#14B8A6', 'plane'),
    ('Other',          'expense', '#64748B', 'circle-ellipsis'),
    -- Income
    ('Salary',         'income',  '#22C55E', 'briefcase'),
    ('Freelancing',    'income',  '#0EA5E9', 'laptop'),
    ('Business',       'income',  '#6366F1', 'building-2'),
    ('Investments',    'income',  '#84CC16', 'trending-up'),
    ('Gifts',          'income',  '#D946EF', 'gift'),
    ('Other',          'income',  '#64748B', 'circle-ellipsis')
) as v (name, type, color, icon)
where not exists (
  select 1
  from public.categories c
  where c.is_default
    and c.type::text = v.type
    and lower(btrim(c.name)) = lower(btrim(v.name))
);
