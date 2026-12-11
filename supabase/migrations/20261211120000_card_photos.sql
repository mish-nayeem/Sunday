-- Products → a product → IMAGES → "On card": which of a product's photos its
-- shop card slides through, and in what order (the admin taps them in
-- turn). Empty or null: every photo, in the product's own photo order, as
-- before. The product page still shows all of them.
alter table public.products add column if not exists card_images text[];
