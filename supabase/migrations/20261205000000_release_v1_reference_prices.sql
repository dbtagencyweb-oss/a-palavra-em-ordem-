-- Keep the admin's estimate in line with the V1 catalog prices.
-- Hotmart checkout prices and existing entitlements are independent of this table.
update public.products as product
set preco_referencia = launch.price
from (values ('fundador', 97), ('anual', 147)) as launch(code, price)
where product.code = launch.code
  and product.preco_referencia is distinct from launch.price;
