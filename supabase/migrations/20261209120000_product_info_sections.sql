-- The folds on a product's page (Product details, Sizing, Delivery and
-- returns…), set per product in Admin → the product form → PRODUCT PAGE
-- FOLDS: which ones, in what order, with what titles, and folds of the
-- admin's own with their own text.
--
-- A list of { kind, title, body }:
--   kind  details | sizing | delivery | look | text
--         (details, sizing, delivery and look fill themselves in, as before;
--          text is the admin's own, its body typed in the form)
-- Empty (null) is the usual three: Product details, Sizing, Delivery and
-- returns — every product saved before this keeps exactly what it showed.

alter table public.products add column if not exists info_sections jsonb;

alter table public.products drop constraint if exists products_info_sections_is_list;
alter table public.products add constraint products_info_sections_is_list
  check (info_sections is null or jsonb_typeof(info_sections) = 'array');
