# 10 · Checklist: testar o SQL e o webhook no Supabase real

Faça os testes que simulam vendas e reembolsos num **projeto Supabase de teste**. Consulte o histórico com `npx supabase migration list --remote` e rode o `--dry-run` antes de aplicar um lote. O projeto de produção já teve objetos publicados pelo SQL Editor, então o histórico sozinho pode sugerir reaplicar migrações que já existem.

## 1. Ligar o projeto

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref SEU-PROJECT-REF
```

O `project-ref` está em Project Settings → General.

## 2. Rodar as migrações

```powershell
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Aplica, em ordem, todas as de `supabase/migrations/`. Depois, no SQL Editor, confira:

```sql
select public.fundadores_vendidos();            -- deve devolver 0
select code, preco_referencia from public.products where code in ('fundador', 'anual');
```

Testes de privacidade da Licença Igreja (pgTAP):

```powershell
npx supabase test db
```

## 3. Preencher a configuração e sincronizar

- `config/produtos-plataforma.json` já mapeia o produto `9132154` e a oferta `cq4a97qp` para o Fundador de **R$ 97 por ano**. Preencha os IDs de outros produtos quando seus checkouts forem aprovados. O plano anual de **R$ 147** exige uma oferta própria antes de começar a aceitar pedidos.
- `config/checkout.json` separa os links de renovação dos links de compra. Cadastre os links de renovação quando as ofertas correspondentes estiverem definidas.
- `20261205000000_release_v1_reference_prices.sql` atualiza a estimativa de receita do painel para os valores V1. Os preços e os pagamentos na Hotmart são configurados na própria plataforma.
- O lançamento do Fundador usa pagamento único, com os adicionais desligados. Limite o lote também na Hotmart. O contador no app não reserva vagas no momento em que o checkout é aberto.
- `content/oferta.json`: para testar o fechamento sem vender 500, ponha `"fundadorLimite": 1` só no projeto de teste e volte para 500 depois.

```powershell
npm run config:sync
```

## 4. Segredos das funções

```powershell
npx supabase secrets set HOTMART_HOTTOK=SEU_HOTTOK KIWIFY_TOKEN=SEU_TOKEN_KIWIFY
```

```powershell
npx supabase secrets set RESEND_API_KEY=SUA_CHAVE EMAIL_FROM="A Palavra em Ordem <ola@seudominio.com.br>"
```

Só se `config/checkout.json` estiver sem os links de renovação:

```powershell
npx supabase secrets set FUNDADOR_CHECKOUT_URL=https://... ANUAL_CHECKOUT_URL=https://...
```

E os do push (já existentes): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

## 5. Publicar as funções

```powershell
npx supabase functions deploy pagamento --no-verify-jwt
```

```powershell
npx supabase functions deploy renovacao-emails
```

```powershell
npx supabase functions deploy convites-emails
```

```powershell
npx supabase functions deploy lembretes
```

## 6. Cadastrar o webhook na plataforma

- **Hotmart** (Ferramentas → Webhook/Postback 2.0): URL
  `https://SEU-PROJECT-REF.supabase.co/functions/v1/pagamento?plataforma=hotmart`
  Eventos: compra aprovada, completa, reembolsada, chargeback, cancelada, atrasada. O hottok de lá é o `HOTMART_HOTTOK`.
- **Kiwify**: URL `https://SEU-PROJECT-REF.supabase.co/functions/v1/pagamento?plataforma=kiwify`, com o token que vai em `KIWIFY_TOKEN`.

## 7. Simular uma venda de teste

Sem gastar dinheiro, mande um evento no mesmo formato da Hotmart (troque o id do produto pelo real do Fundador e o hottok):

```powershell
$body = @{
  id = [Guid]::NewGuid().ToString()
  event = 'PURCHASE_APPROVED'
  data = @{
    product = @{ id = 9132154 }
    buyer = @{ email = 'seu-email-de-teste@exemplo.com' }
    purchase = @{
      transaction = 'TESTE-0001'
      offer = @{ code = 'cq4a97qp' }
      approved_date = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
  }
} | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post -Uri 'https://SEU-PROJECT-REF.supabase.co/functions/v1/pagamento?plataforma=hotmart' -Headers @{ 'X-HOTMART-HOTTOK' = 'SEU_HOTTOK' } -ContentType 'application/json' -Body $body
```

Confira no SQL Editor:

```sql
select product_code, status, preco_fundador, expires_at from public.entitlements where order_id = 'TESTE-0001';
select * from public.webhook_log order by created_at desc limit 5;
select public.fundadores_vendidos();            -- agora 1
```

**Fechamento automático** (com `fundadorLimite: 1`): mande o mesmo comando com outro e-mail e `transaction = 'TESTE-0002'`. Essa venda deve entrar com `preco_fundador = false` e aparecer em:

```sql
select * from public.fundador_excedentes;
```

Abra a LP com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` apontando para esse projeto. Com 1 de 1 vendido, o bloco vira **Acesso anual · R$ 147**. Para desfazer, mande o evento `PURCHASE_REFUNDED` com a mesma transação e um novo identificador de notificação. A vaga da transação volta.

O teste de envio da Hotmart confirma a chegada da notificação. Para validar a entrega completa, confirme também o retorno do checkout a `/obrigado`, o recebimento do link de primeiro acesso e a abertura de uma biblioteca paga usando o e-mail do comprador. [Documentação da Hotmart](https://developers.hotmart.com/docs/pt-BR/tutorials/use-webhook-for-subscriptions/)

## 8. Agendar os e-mails de renovação (uma vez por dia)

SQL Editor, com as extensões `pg_cron` e `pg_net` ligadas:

```sql
select cron.schedule('renovacao-emails', '0 12 * * *', $$
  select net.http_post(
    url := 'https://SEU-PROJECT-REF.supabase.co/functions/v1/renovacao-emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || 'SUA_SERVICE_ROLE_KEY'));
$$);
```

Teste agora, sem esperar: dê ao seu entitlement de teste um vencimento em 15 dias e chame a função na mão.

```sql
update public.entitlements set expires_at = now() + interval '14 days 23 hours' where order_id = 'TESTE-0001';
```

```powershell
Invoke-RestMethod -Method Post -Uri 'https://SEU-PROJECT-REF.supabase.co/functions/v1/renovacao-emails' -Headers @{ Authorization = 'Bearer SUA_SERVICE_ROLE_KEY' }
```

Deve responder `enviados: 1` e o e-mail chega. Chamar de novo responde `enviados: 0` (cada aviso sai uma vez, registrado em `renovacao_avisos`).

### E-mails dos convites de Semeador (a cada 5 minutos)

Antes, aplique `20261217000000_sower_invites.sql` e `20261217010000_sower_invite_emails.sql` e publique `convites-emails`. Ao aplicar a primeira, quem já é Semeador recebe 3 convites, com 60 dias contados desse momento.

```sql
select cron.schedule('convites-emails', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://SEU-PROJECT-REF.supabase.co/functions/v1/convites-emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || 'SUA_SERVICE_ROLE_KEY'));
$$);
```

Usa os mesmos segredos da renovação (`RESEND_API_KEY`, `EMAIL_FROM`). Opcionais: `ANUAL_V1_CHECKOUT_URL` (checkout do Premium de R$ 167, usado quando as vagas de Semeador acabam; sem ele, o botão abre o app) e `APP_URL` (padrão `https://app.apalavraemordem.com.br`).

| E-mail | Para quem | Quando |
| --- | --- | --- |
| `convite` | endereço digitado pelo Semeador | logo depois do envio |
| `boas_vindas` | convidado | logo depois do aceite |
| `dia25` | convidado sem plano próprio | faltando 5 dias |
| `dia30` | convidado sem plano próprio | no fim do presente |
| `semeador_fim` | Semeador sem Acesso Família | no fim do presente, só com `familia.checkout` preenchido em `config/checkout.json` |

Para ver os avisos de um convite de teste sem esperar, mude a data e chame a função na mão:

```sql
update public.convites set acesso_ate = now() + interval '5 days' where codigo = 'CODIGO';  -- dia25
update public.convites set acesso_ate = now() where codigo = 'CODIGO';                       -- dia30
select * from public.sower_emails_due(true);                                                  -- o que sairia agora
select * from public.convite_avisos order by sent_at desc;                                    -- o que já saiu, e as recusas
```

## 9. Conta dos compradores

- Authentication → URL Configuration: **Site URL** = domínio do app; em **Redirect URLs**, `https://SEU-DOMINIO/**` (e `http://localhost:5174/**` para testar local).
- Habilite o provedor **Email** e a confirmação de e-mail. Em **Email Templates**, use `supabase/templates/link-magico.html` em **Magic Link** e **Confirm signup**. Use `supabase/templates/recuperar-senha.html` em **Reset password**.
- No provedor **Email**, habilite **Require current password when updating** para validar no servidor a senha atual informada no Perfil. A recuperação por e-mail usa a sessão do link para alterar a senha.
- Configure o envio pelo SMTP do projeto em **Authentication → SMTP Settings**. Com esses modelos, o comprador pode abrir o e-mail no dispositivo que preferir e confirmar o link no app.
- Configure o retorno do checkout da Hotmart para `https://app.apalavraemordem.com.br/obrigado` e inclua `https://app.apalavraemordem.com.br/ativar-conta` nas URLs de redirecionamento do Supabase caso o domínio inteiro ainda esteja fora da lista.
- Para ativar o primeiro acesso automático das novas compras do Fundador e do Anual, aplique `20261205010000_purchase_access_emails.sql` depois da migração do webhook atômico. Publique o app e atualize os modelos de e-mail antes de publicar `pagamento` com `PURCHASE_ACCESS_EMAIL_ENABLED=true` no Supabase. Confira também o limite do SMTP e de OTP para o volume esperado. [Limites de envio do Supabase](https://supabase.com/docs/guides/auth/rate-limits)
- Faça uma compra de teste com um e-mail diferente do administrador, por um dos botões públicos. Confira o retorno do checkout, espere o e-mail de acesso chegar automaticamente e abra o link em uma janela anônima. O botão **Confirmar e entrar no app** deve levar à tela de acesso liberado. Abra um conteúdo pago para verificar a liberação.
- Em `/obrigado`, confira o reenvio em **Não recebi o e-mail**. Use **Definir senha da conta (opcional)** para testar o login com senha em `/entrar` e **Esqueci minha senha** para testar a recuperação. Se o envio automático falhar, a compra continua registrada e a resposta `503` permite uma nova tentativa do webhook. Confira o histórico do webhook na Hotmart para acompanhar o resultado.
- No **Perfil → Minha conta**, confira nome, e-mail e data de criação. Edite o nome, altere a senha e saia. Entre de novo com a nova senha e confirme o nome atualizado. O nome fica no cadastro de autenticação do usuário e o plano continua vindo da compra.
- Abra o app sem sessão e inicie a jornada gratuita. Confira que é possível entrar, concluir o primeiro dia e voltar ao mapa sem cadastro.

Para repetir a jornada de conta no Chromium com dados fictícios, rode `npm run test:account`. O teste sobe uma instância local em outra porta e simula a autenticação, a compra e a recuperação, sem enviar e-mails reais.

## 10. Variáveis do app e da LP (`.env.local` ou na hospedagem)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_HOTMART_CHECKOUT_FUNDADOR_V1_URL` (opcional, substitui o checkout verificado no catálogo), `VITE_HOTMART_CHECKOUT_ANUAL_V1_URL` (anual de R$ 147), `VITE_VAPID_PUBLIC_KEY`, `VITE_APP_URL`.

Use `utm_source`, `utm_medium` e `utm_campaign` nos links dos anúncios. A página de vendas repassa as UTMs à Hotmart e ao app. O checkout do app envia a origem e a campanha, além de `src` com a origem para o webhook e `sck` com o local do botão. O painel `/admin` filtra vendas por origem. A campanha pode ser conferida no relatório de origem da Hotmart. [Relatório de origem da Hotmart](https://suportehotmart.zendesk.com/hc/pt-br/articles/216441797-Como-identificar-a-origem-das-minhas-vendas-na-Hotmart)

### Rastreamento comercial APEO V1.0

A página de vendas é servida em `/lp/` no domínio comercial. O aplicativo usa `app.apalavraemordem.com.br` e seu rastreamento interno é enviado ao Supabase. O Pixel usa a fonte **APEO | Web | Produção** (`2270390756882015`) apenas na página comercial, com consentimento persistido por até 180 dias e disponível para alteração no rodapé. A aplicação configura `autoConfig=false` e inicializa sem correspondência avançada ou parâmetros de evento. O SDK pode coletar dados técnicos do navegador. [Requisitos da Meta para compartilhamento de dados](https://business.secure.facebook.com/business/data-privacy/compliance)

| Configuração do build | Valor inicial | Quando alterar |
|---|---|---|
| `VITE_META_PAGEVIEW_ENABLED` | `false` | Use `true` depois de confirmar no Gerenciador que `PageView` é permitido para essa fonte em configuração básica. |
| `VITE_CAPTURE_FBCLID` | `false` | Use `true` após validar a captura própria desse identificador. O código guarda o valor apenas na sessão do domínio comercial, com consentimento de anúncios. |
| `VITE_PURCHASE_ACCESS_VALIDATED` | `false` | Use `true` após validar a entrega do acesso de uma compra aprovada de ponta a ponta. |

`PageView` é o único evento elegível neste código. `ViewContent`, `Lead`, `CompleteRegistration`, `InitiateCheckout` e `Purchase` permanecem bloqueados. Os eventos de cliques e vídeo são internos. A integração de servidor com a Meta fica para uma etapa posterior, sujeita às regras da fonte.

As cinco UTMs ficam na atribuição própria. Remova e-mails, nomes, referências a crenças ou atributos pessoais dos nomes de campanhas. O checkout repassa as etiquetas de campanha e os campos de origem da Hotmart. O Pixel recebe a URL comercial sem a query de atribuição, e o código não anexa `fbclid`, perfis, escolhas, conteúdo de estudos ou identificadores da conta ao evento. [Parâmetros de origem da Hotmart](https://suportehotmart.zendesk.com/hc/pt-br/articles/216441797-Como-identificar-a-origem-das-minhas-vendas-na-Hotmart)

#### Validação antes da publicação

1. No Gerenciador de Eventos, selecione o portfólio **DBT Digital** e a fonte **APEO | Web | Produção**. Confira a categoria Religião e a configuração básica, confirme a elegibilidade de `PageView` e desative a correspondência avançada e os eventos automáticos. Verifique se a Hotmart, o GTM ou outro integrador já usa essa fonte.
2. No Supabase, aplique `20261207000000_commercial_purchase_receipts.sql` antes de publicar a nova função `pagamento`. A função mantém a validação de autenticação e chama a transação existente de permissões. Em Hotmart, o valor e a moeda vêm de `purchase.price` da notificação autenticada. Esse campo representa o preço da oferta no pedido. Transações históricas e pedidos sem esses campos ficam com valores vazios. O indicador de receita no painel continua usando preço de referência. [Eventos de pedido da Hotmart](https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/)
3. Em um teste controlado, use a oferta `cq4a97qp`. Confira o pedido aprovado no Supabase, o e-mail automático, a entrada sem senha e a abertura de conteúdo pago. Confira um reenvio da notificação e o registro único do pedido. Após a entrega validada, ajuste `VITE_PURCHASE_ACCESS_VALIDATED` para o build comercial.
4. Quando houver autorização para publicar e `PageView` estiver permitido, configure as variáveis no ambiente que gera `dist` para Cloudflare Pages. Abra **Testar eventos** no Gerenciador. Em navegador limpo, abra `/lp/`, recuse e confira no painel de rede que o SDK não carregou. Aceite pelo rodapé e confira um `PageView` sem parâmetros comerciais adicionais. Verifique **Diagnóstico** e o evento recebido. Repita no subdomínio do app e no preview para confirmar a ausência do SDK. Revogue no rodapé e confirme o bloqueio nas visitas seguintes.

## 11. Na plataforma de pagamento (não é código)

- Garantia do produto: **30 dias**.
- Fundador e anual como **pagamento único** (sem recorrência).
- Order bumps desligados no checkout de Fundador (para reativar: `content/oferta.json` → `bumps.ativos` e ligar na plataforma).

## 12. Growth Analytics

### Arquitetura e privacidade

- O módulo fica na aba **Growth Analytics** do painel existente. Reutiliza a autenticação, a verificação de administrador, a tabela de eventos, o registro de pagamentos e as permissões já concedidas.
- O rodapé da página comercial controla a medição própria separadamente do consentimento de anúncios. Com aceite, um cookie de 30 dias compartilha apenas um código aleatório entre o domínio comercial e o app. Recusar ou revogar faz o navegador parar de registrar novos eventos com esse código. Os cookies de login continuam locais ao app.
- O servidor aceita apenas as seis UTMs e os sete parâmetros comerciais definidos em `growthTags.ts`. Use códigos neutros. A validação descarta emails, identificadores de clique publicitário e campos desconhecidos. Os eventos comerciais ficam separados dos eventos de estudo no mesmo armazenamento e o relatório retorna somente agrupamentos.
- O checkout usa um código aleatório de 29 caracteres em `sck`. A Hotmart devolve `purchase.origin.sck` no webhook. O relatório exige correspondência com um clique registrado dentro da janela e escolhe a primeira transação correspondente quando o código é reutilizado. Uma compra sem esse vínculo fica como **Não atribuído**, mesmo com um `src` legado. O backend deixa a liberação e a entrega de acesso no fluxo atual por email confirmado. [Webhook de pedidos da Hotmart](https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/)
- A atribuição escolhe a primeira ou a última origem conhecida no intervalo de 7, 15 ou 30 dias antes do evento. Acesso direto não apaga uma origem anterior. A tela do app reaproveita a preferência consentida na página comercial. Para uma visita nova, prefira anunciar a página comercial, onde a preferência pode ser escolhida.
- O RPC público valida estrutura, tamanho e frequência por código do navegador. A RLS impede a gravação direta de eventos Growth. Usuários comuns não têm acesso aos relatórios, custos ou links administrativos. O limite por código reduz reenvios, mas não substitui um limite de infraestrutura caso haja abuso de múltiplos códigos.
- O sistema registra clique de saída. Abertura confirmada no checkout exigiria um sinal confiável da Hotmart. Histórico de estudo, identificadores publicitários e eventos Growth permanecem fora do Pixel e da API de Conversões. O período de retenção do histórico pseudônimo no banco deve ser aprovado antes de padronizar expurgo ou anonimização. Os 30 dias são a janela de atribuição e do cookie, não um prazo de exclusão de registros.

### Leitura do painel

- Datas no fuso America/Sao_Paulo. A conversão da landing usa visitantes consentidos e cadastros posteriores vinculados ao mesmo código dentro do período. As demais etapas são contagens por data do evento.
- Faturamento bruto soma o valor registrado no webhook. Receita após reembolsos subtrai o valor aprovado registrado nas devoluções integrais conhecidas, pela data da reversão. Reembolso e chargeback do mesmo pedido não contam duas vezes. Valores ausentes ou de outra moeda deixam o total em BRL sem dados. Não há conversão cambial nem estimativa pelo preço de tabela.
- CPL usa cadastros atribuídos a mídia paga. CPA usa compradores únicos contados no backend. ROAS usa somente valor atribuído a mídia paga, sem parceiros, cuja campanha e granularidade correspondam a custos cadastrados no mesmo dia da venda. ROAS após reembolso usa o dia da venda original para comparar custos e fica indisponível quando há reversão de campanha paga sem esse vínculo no recorte.
- CTR e CPC usam impressões e cliques do CSV ou do lançamento manual. Ticket médio divide o faturamento pelas vendas aprovadas. Lucro líquido, margem e ROI ficam como **Sem dados** até haver taxas, comissões e custos variáveis reconciliados.
- Use um único nível de investimento por campanha, canal e dia. O CSV usa ponto e vírgula e datas `AAAA-MM-DD`. A prévia valida até 300 linhas. O servidor aplica o lote integralmente e só atualiza chaves existentes quando a substituição é selecionada.
- Os modelos de links usam UTMs estáticas e códigos de parceiro ou indicação. O QR é gerado no navegador e exportado em PNG. Quando usar um ID de campanha no anúncio, registre esse mesmo ID em Investimento. Os filtros e o CSV incluem resultados agrupados por criativo. O cadastro de metadados de criativos e parceiros fica para a próxima fase.

### Publicação e reversão

1. Em projeto de teste, aplique `20261208000000_growth_foundation.sql`. Use os valores existentes de `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` do projeto de teste. O módulo não exige novas credenciais.
2. Rode `npm test`, `npm run typecheck`, `npm run test:account` e o build. Valide no teste um link da landing, recusa e revogação, a passagem ao app, uma compra consentida com `sck` visível no webhook, a entrega do acesso e um reembolso. Verifique também acesso negado com uma conta comum.
3. Com autorização, aplique a migration em produção antes de publicar o frontend. O webhook atual já grava `sck` e continua sendo o mesmo. Preserve `VITE_PURCHASE_ACCESS_VALIDATED=true` no build comercial e mantenha as flags da Meta desligadas conforme a configuração atual.
4. Se for necessário reverter, aponte a Cloudflare Pages para a versão anterior ou publique o frontend anterior. A migração é aditiva. Preserve os registros para auditoria. Caso precise interromper a coleta imediatamente, revogue a execução de `growth_capture` das funções `anon` e `authenticated` com autorização operacional.

Próximas fases incluem conciliação de taxas e reembolsos parciais, metadados e miniaturas de criativos, cadastro institucional de parceiros e relatórios por coorte. Meta Marketing API e Google Ads API são integrações futuras de leitura. Portal de parceiros, afiliados, comissões, alertas e relatórios automatizados permanecem no roadmap.

## 13. Homologação final do Growth Analytics

**Publicação autorizada concluída.** A migration `20261208000000_growth_foundation.sql` foi aplicada em produção. A versão do Cloudflare Pages é `d73eb2c7`. A validação pública confirmou checkout nos dois domínios, login obrigatório no admin e ausência de requisições à Meta. O banco confirmou as restrições de leitura comercial e a permissão ativa da compra controlada. O Supabase não listou backup físico disponível. O schema afetado foi registrado antes da migração. A versão anterior para reversão do frontend é `6e763972-93a5-4178-8b14-bc441d7fdfeb`.

**Atualização após a compra controlada de 7 de dezembro de 2026. APROVADO COM RESSALVAS.** A Hotmart devolveu o código exato `g7a4b19e2c8d54730ab6f9021de35` no pedido `HP3928133471`. A consulta de leitura ao recibo de produção confirmou R$ 1,00 em BRL e envio automático de acesso. O teste comprova o transporte do código pelo checkout real. A atribuição da campanha foi validada separadamente no Supabase de homologação. A publicação do módulo ainda depende de autorização e do roteiro abaixo. As macros dinâmicas da Meta continuam pendentes e fora da ativação.

**BLOQUEADO PARA PRODUÇÃO.** A validação local e a instalação em `apeo-homologacao` (`iqpusedgotaiegaygnlv`) passaram. As 21 migrations foram instaladas nesse projeto. Os testes de atribuição e permissões rodaram no banco hospedado e reverteram suas fixtures ao terminar. A função `pagamento` de homologação recebeu uma notificação fabricada e autenticada por segredo exclusivo de teste, registrou um único recibo de R$ 97,00 com o `sck` esperado e concedeu o acesso fictício sem disparar e-mail. Falta uma transação isolada originada pela Hotmart para comprovar que o provedor devolve o código. A consulta anterior ao banco de produção foi somente leitura. Nenhuma oferta, integração de anúncios, configuração de entrega ou versão publicada em produção foi alterada.

### Revisão visual local

Abra [Homologação Growth](http://127.0.0.1:5260/homologacao-growth), escolha um estado e entre em **Entrar com e-mail e senha** usando `homologacao@example.invalid` e `growth-fixture`. Abra **Growth Analytics**. As credenciais só funcionam no servidor de fixtures. O banner marca dados fictícios. Para reiniciar o servidor local, use `node scripts/growth-homologation.mjs`. A prévia escuta apenas em loopback e usa uma API simulada somente leitura.

- Capturas em `test-results/growth-homologation/` para desktop, mobile, sem dados, carregando e erro.
- O teste de navegador acompanhou a rede na página comercial e no painel local. Nenhum pedido a domínios da Meta apareceu. A API de Conversões continua sem integração ativa.
- A LP de teste usa `?utm_source=homologacao&utm_medium=test&utm_campaign=apeo_growth_validation&utm_content=criativo_teste_001`. O teste financeiro isolado usa uma classificação sintética de mídia paga para exercitar CPA e ROAS.

### Evidência e limites

| Checagem | Resultado |
|---|---|
| Migration Growth | Aditiva. Índices, funções, restrições e RLS passaram em PostgreSQL 18 local com schema representativo, funções vigentes do webhook e fixtures em transação descartada. A instalação completa do Supabase ainda precisa passar no projeto isolado. |
| Consentimento e domínios | Recusa, aceite, transição LP → app e revogação passaram em navegador com os domínios simulados localmente. O identificador opaco permaneceu o mesmo após o aceite e a revogação bloqueou novas capturas. |
| Origem e repetição | Primeira e última origem, compra direta, compra após cadastro, parceiro, código ausente, inválido, expirado ou reutilizado passaram com fixtures. Reembolso mais chargeback do mesmo pedido foram deduplicados. Os testes de conta preservaram a entrada e o acesso após a compra simulada. |
| Segurança | O backend bloqueou leitura de relatórios e inserção direta de eventos Growth para um usuário comum. O RPC público valida tipos, tamanho e ritmo por pseudônimo. O painel recebe agrupamentos sem e-mail. |
| Hotmart | `sck` é o parâmetro do checkout e `data.purchase.origin.sck` é o campo do webhook 2.0. O recibo grava esse valor em `checkout_source`. A origem depende de um clique interno com o mesmo código dentro da janela. Só o primeiro pedido aprovado com um código reutilizado é elegível. O token de atribuição não libera acesso nem prova a identidade do comprador. A consulta somente leitura encontrou cinco aprovações históricas da Hotmart, todas sem `checkout_source`. Portanto o histórico atual também não comprova retorno real de `sck`. |
| Meta | Identificadores estáveis são a opção escolhida. Os testes aceitam IDs resolvidos e descartam expressões como `{{campaign.id}}` se chegarem literalmente. As páginas oficiais de parâmetros dinâmicos pediram login ou ficaram inacessíveis. No Gerenciador, abra o editor de parâmetros do anúncio e confirme os campos de ID de campanha, conjunto e anúncio. Confira os valores resolvidos na prévia do destino antes de usar os parâmetros. Nenhuma macro nova foi inserida nos modelos. |

O identificador usa caracteres hexadecimais aleatórios e não carrega email. A revogação interrompe novas capturas no navegador. O prazo de retenção dos eventos do servidor segue pendente de decisão da operação. O limite por pseudônimo reduz abuso repetido e merece monitoramento de volume após publicação. [Webhook 2.0 da Hotmart](https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/) · [Parâmetros de URL da Meta](https://www.facebook.com/business/help/1016122818401732)

### Conciliação financeira

| Indicador | Esperado e obtido na fixture |
|---|---:|
| Investimento | R$ 100,00 |
| Vendas aprovadas e compradores únicos | 5 e 5 |
| Valor unitário da fixture | R$ 97,00 |
| Faturamento bruto histórico | R$ 485,00 |
| Reembolso integral | R$ 97,00 |
| Receita após devolução | R$ 388,00 |
| Compras sem devolução | 4 |
| CPA por comprador aprovado | R$ 20,00 |
| ROAS bruto | 4,85× |
| ROAS após devolução | 3,88× |
| CPA por comprador retido | R$ 25,00 no cálculo manual. O indicador não está disponível no MVP. |

CPA divide o investimento pelos compradores únicos aprovados com mídia atribuída. ROAS divide a receita atribuída pelo investimento correspondente. A fixture com venda orgânica e venda não atribuída elevou o faturamento geral a R$ 679,00 e manteve o ROAS de mídia em 4,85×. Receita líquida, margem e ROI permanecem indisponíveis sem taxas e custos conciliados. Os valores são sintéticos.

### Pendências manuais no ambiente externo

1. No Supabase, crie ou indique um projeto distinto, por exemplo `apeo-homologacao`. Confirme a organização, plano e eventual custo no painel. Informe o nome ou referência do projeto. Use apenas a URL e a chave publicável desse projeto no frontend de teste. Guarde credenciais de função em segredos do próprio projeto. [Chaves de API do Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
2. Com o projeto isolado identificado, faça a prévia com `npx supabase db push --remote=REF_HOMOLOGACAO --include-all --dry-run`, confira o alvo e aplique com o mesmo `--remote=REF_HOMOLOGACAO`. Num projeto novo, instale a cadeia completa de migrations. Crie um usuário de teste com e-mail confirmado e adicione somente esse endereço a `public.admins` no projeto isolado. Configure as URLs de autenticação e, se testar o e-mail, use SMTP e domínios de homologação.
3. Na Hotmart, use **Teste de envio** apenas com uma configuração que aponte ao endpoint isolado. Confira resposta e conteúdo em **Histórico**. Esse envio valida a recepção do webhook. A existência de credenciais sandbox para a API não demonstra a existência de um checkout sandbox para a oferta Fundador. Confirme com a Hotmart se há um checkout isolado disponível para a sua conta. Evite conectar fictícios ao webhook de produção. [Teste de envio da Hotmart](https://suportehotmart.zendesk.com/hc/pt-br/articles/360001491352-Como-configurar-a-API-do-meu-produto-usando-o-Webhook-Postback) · [Sandbox da API Hotmart](https://developers.hotmart.com/docs/pt-BR/start/app-auth/)
4. Se a Hotmart exigir uma compra real, confirme antes a separação de produto, oferta e webhook, de modo que o pedido não apareça nos relatórios de produção. O preço público Fundador verificado na publicação anterior era R$ 97,00. O custo de um checkout isolado precisa ser confirmado antes da autorização. Depois de aprovado o custo, o operador abre a LP de teste com os quatro identificadores, consente, anota o `sck` do checkout, faz manualmente a compra no ambiente isolado e compara esse código com `data.purchase.origin.sck` no histórico e com a atribuição no admin. Nenhuma oferta nova ou cobrança foi efetuada nesta homologação.

### Ordem de publicação e rollback

| Etapa | Execução |
|---|---|
| 1. Backup | Manual. Confirmar backup restaurável de produção e registrar a versão atual de Cloudflare Pages, a função `pagamento` e o histórico de migrations. |
| 2. Revisão da migration | Automatizável. Conferir a prévia, dependências, permissões e escopo após passar no Supabase isolado. |
| 3. Migração em produção | Automatizável após autorização explícita. Aplicar somente a versão aprovada. |
| 4. Compatibilidade | Automatizável. Verificar os objetos adicionados e a versão publicada com consulta de leitura e smoke test. |
| 5. Backend | Manual na decisão. A função de pagamentos atual já grava `checkout_source`. A publicação do Growth requer as funções da migration. Evite republicar a função Edge sem motivo. |
| 6. Frontend | Automatizável após autorização. Gerar o build com `VITE_PURCHASE_ACCESS_VALIDATED=true` e flags de envio para a Meta desligadas. Publicar no Cloudflare Pages. |
| 7. Smoke tests | Automatizável. Conferir LP, app, login, admin, RLS e ausência de chamadas à Meta. |
| 8. Checkout e acesso | Manual. Conferir o destino e validar o primeiro pedido legítimo após a publicação autorizada, com e-mail e conteúdo pago. |
| 9. Growth | Manual e automatizável. Conferir a origem do pedido legítimo quando houver consentimento e correspondência, fórmula e lançamento de custo controlado conforme operação. |
| 10. Monitoramento | Manual. Acompanhar entregas do webhook, erros de autenticação, volume de eventos e proporção de vendas não atribuídas. |
| 11. Rollback | Após autorização, promova a versão anterior no Cloudflare Pages e confira checkout e acesso. Se necessário, suspenda só a ingestão `growth_capture` revogando execução de `anon` e `authenticated`. Mantenha as tabelas, eventos, compras, usuários e permissões. Restaurar o banco inteiro poderia perder transações legítimas realizadas depois do backup. |

## 14. Avaliação final do Pixel para lançamento

Fonte **APEO | Web | Produção**, ID `2270390756882015`. A categoria informada é **Religião**, com configuração básica. A tela autenticada de restrições por evento e a configuração do parceiro Hotmart ainda precisam ser verificadas. As três ativações ficam pendentes.

| Evento | Fonte e gatilho planejados | Condição para liberar |
|---|---|---|
| `PageView` | Implementação existente em `apalavraemordem.com.br/lp/` após consentimento publicitário. | Confirmar que a fonte aceita esse evento. Auditar os dados efetivos do SDK, inclusive URL, referenciador, cookies e metadados automáticos. A presença do evento no Gerenciador não basta para aprovar o conteúdo transmitido. |
| `InitiateCheckout` | Hotmart via Web, pela opção de visita à página de pagamento. | Confirmar que o checkout realmente carregou, que o consentimento no domínio Hotmart precede o disparo e que o payload respeita as restrições. O clique de saída continua sendo um evento interno do Growth. |
| `Purchase` | Hotmart via Web, como vendas realizadas, após pagamento aprovado. | Confirmar o comportamento e os dados por meio de pagamento. A documentação da Hotmart descreve variações entre pagamentos imediatos e não imediatos e possíveis parâmetros automáticos de produto e oferta. A validação deve provar que pendência, boleto ou Pix gerado e reabertura da confirmação não geram uma compra indevida ou duplicada. |

Referências oficiais para a revisão: [Meta e dados compartilhados](https://business.secure.facebook.com/business/data-privacy/compliance), [dados que o SDK pode coletar](https://developers.facebook.com/docs/meta-pixel/) e [opções avançadas da Hotmart](https://suportehotmart.zendesk.com/hc/pt-br/articles/6565866201741-Como-configuro-as-op%C3%A7%C3%B5es-avan%C3%A7adas-do-pixel-de-rastreamento-no-meu-produto).

### Auditoria e controles

- Um Chromium descartável inspecionou as requisições na LP, no app e na abertura do checkout do Fundador. Nenhuma tentativa de requisição à Meta foi registrada. Na LP, o teste simulou uma preferência de anúncios aceita para verificar que o controle global do build prevalece. O checkout foi verificado em uma sessão nova, sem preencher dados ou efetuar pagamento.
- Os nove testes do Pixel passaram. A implementação aceita somente um `PageView` sem parâmetros personalizados, limita o domínio e a rota, exige consentimento e chama `consent revoke` após revogação. O teste usa um SDK simulado e a inspeção pública confirma apenas o estado desligado. Os dados que seriam transmitidos com a integração ativa ainda precisam de auditoria controlada. Chamadas de servidor não são visíveis no navegador.
- No Gerenciador de Eventos, abra a fonte e inspecione **Configurações → Restrições de dados**. Confirme a aceitação de cada evento e a configuração de correspondência avançada e eventos automáticos. Na Hotmart, consulte **Ferramentas → Pixel de Rastreamento → Fundador**. Revise os seletores Web, API e eventos sem salvar a ativação. Verifique o consentimento próprio do checkout, pois a preferência local da LP não se aplica automaticamente a `pay.hotmart.com`.
- Se um evento puder ser auditado em ambiente controlado e for elegível, inspecione cada tentativa de rede antes do envio externo para verificar dados e identificadores. Quando autorizado, valide um evento por vez em **Testar eventos**, com as demais fontes e os outros eventos bloqueados. Não mantenha uma configuração que exponha sinais de crença individual ou dependa de contornar uma restrição. Use a LP como fonte única de `PageView` e a Hotmart como fonte única dos eventos do checkout que forem aprovados.
- Desativação na LP: a revogação é imediata para o navegador. O controle geral atual é `VITE_META_PAGEVIEW_ENABLED`, que exige nova publicação ou reversão do frontend. Ele não é um interruptor remoto instantâneo para abas abertas. Na Hotmart, o controle é por evento e canal no painel. Sem comprovar o controle de interrupção exigido para a fonte, mantenha o evento desligado.
- Pixel no app, correspondência avançada, eventos automáticos, captura de `fbclid` e API de Conversões permanecem fora da ativação. A inspeção não alterou Growth, checkout, webhook, e-mails ou produção.

### Atualização após o teste oficial da Hotmart

A operação informou que a Hotmart foi configurada via Web e API para a fonte `2270390756882015` e que `PageView` e `InitiateCheckout` foram processados em ambiente de teste. Recebimento técnico não confirma a adequação dos dados, o consentimento no checkout, a deduplicação entre navegador e servidor ou o comportamento de `Purchase`. A CAPI do parceiro é independente da LP. O APEO continua sem CAPI própria.

- **LP:** os 15 testes direcionados do Pixel e do Growth passaram. A versão existente exige consentimento afirmativo válido, aplica `autoConfig=false`, limpa a query antes de inicializar o SDK e faz uma única chamada `trackSingle` para `PageView`, sem parâmetros personalizados. `InitiateCheckout` e `Purchase` continuam bloqueados no código. A rota comercial e o domínio são verificados antes da inicialização, com o subdomínio do app fora do escopo.
- **Auditoria sem envio:** um navegador interceptou todas as requisições, serviu localmente o SDK público da Meta e usou marcadores fictícios. Antes do consentimento, zero tentativas. Após o aceite, o SDK tentou carregar o script e a configuração do Pixel, com identificação do domínio no pedido de configuração. Nem o marcador de campanha nem o marcador de clique apareceram nessas tentativas. O teste bloqueou a configuração remota, portanto não observou um payload final de conversão. Nenhuma requisição desse navegador chegou à Meta.
- **Decisão:** manter o `PageView` próprio desligado. A avaliação da fonte e do payload da LP continua pendente. Também é preciso verificar a origem do `PageView` da Hotmart para evitar duas integrações medindo a mesma visualização. Não acrescentar eventos comerciais no código do APEO. Para a configuração já ativada no parceiro, revisar o consentimento efetivo e, para a mesma ação enviada pelos dois canais, a correspondência de nome e `eventID`/`event_id` em **Testar eventos** e **Diagnóstico**. Se isso não puder ser comprovado, mantenha o evento sem aprovação e desabilite-o na configuração do parceiro antes de usá-lo em campanha. [Deduplicação recomendada pela Meta](https://developers.facebook.com/docs/marketing-api/conversions-api/deduplicate-pixel-and-server-events/)
- **Desligamento:** a revogação chama `consent revoke` no navegador. A chave `VITE_META_PAGEVIEW_ENABLED` ou a reversão do deploy controla novas cargas da LP. Não existe uma chave global instantânea para abas já abertas na implementação atual. O controle da Hotmart é independente e deve abranger Web e API. Não foi introduzida funcionalidade nova nesta revisão.
- **Growth Analytics:** o teste confirmou a aceitação de IDs resolvidos em `campaign_id`, `adset_id` e `ad_id` com `utm_source=meta` e `utm_medium=paid_social`. IDs permanecem como texto. O Growth agrupa por `campaign_id`, mantém o conjunto em `adset_id` e usa `ad_id` como identificador do anúncio no agrupamento de criativo quando `creative_id` está ausente. Macros literais e `fbclid` ficam fora da atribuição. Como a página oficial de sintaxe requer acesso ao ambiente da Meta, valide no editor autenticado de **Parâmetros de URL** a resolução dos candidatos `{{campaign.id}}`, `{{adset.id}}` e `{{ad.id}}` antes de usá-los. IDs fixos já podem ser usados nos links para medir campanhas no Growth.
