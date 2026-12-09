-- Product page folds (20261209120000_product_info_sections): a list, or
-- nothing for the usual three. Runs in one transaction, rolled back.
\set ON_ERROR_STOP 1
begin;

do $$
declare pid uuid;
begin
  insert into products (name, slug, price, category, description)
  values ('Fold Tee', 'fold-tee-' || substr(md5(random()::text), 1, 6), 1000, 't_shirts', 'A tee.')
  returning id into pid;
  if (select info_sections from products where id = pid) is not null then raise exception 'a new product should follow the usual folds'; end if;
  update products set info_sections = '[{"kind":"text","title":"Fabric","body":"Linen."},{"kind":"sizing","title":"Sizing","body":""}]' where id = pid;
  if jsonb_array_length((select info_sections from products where id = pid)) <> 2 then raise exception 'folds not kept'; end if;
  begin
    update products set info_sections = '{"kind":"text"}' where id = pid;
    raise exception 'a non-list was accepted';
  exception when check_violation then null;
  end;
  raise notice 'ok: folds are a list, or nothing for the usual three';
end $$;

rollback;
