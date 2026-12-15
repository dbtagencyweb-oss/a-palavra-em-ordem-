-- Execute manually as a database administrator before banning the Auth user.
-- Change the entitlement status so that existing sessions also lose premium access.
update public.entitlements
   set status = 'expirado', expires_at = now(), updated_at = now()
 where provider = 'manual'
   and order_id = 'hotmart-review'
   and product_code = 'fundador'
   and email = 'avaliacao@apalavraemordem.com.br'
   and origem = 'cortesia';
