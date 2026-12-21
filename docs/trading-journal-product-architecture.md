# NexTool Trading Journal — produto e arquitetura (MVP)

**Estado:** decisão de arquitetura para implementação local; ainda não aprovada para deploy nem para aplicar migrações no Supabase remoto.

## Produto

NexTool reúne soluções tecnológicas para traders em um único produto. O site público apresenta as soluções; a aplicação privada oferece uma conta NexTool individual, com diário e análise dos históricos de trading do próprio usuário.

O usuário NexTool pode cadastrar várias **contas de trading** (perfis lógicos de corretora/conta) e importar históricos de fontes distintas. Uma conta de trading não é a identidade do usuário nem uma credencial da corretora. Não pedimos nem guardamos senha de operação.

## MVP

1. Cadastro/login individual por e-mail e senha, usando Supabase Auth.
2. Área autenticada com várias contas de trading por usuário.
3. Importação manual de histórico MT4, com prévia e revisão antes de salvar; manter o parser isolado do banco até o fluxo de autenticação e políticas ser validado.
4. Preservar cada registro de origem. Reimportações devem ser idempotentes pela identidade de origem; agrupamentos de registros são manuais e não alteram os fatos importados.
5. Diário com notas/tags e relatórios filtráveis por período, conta, plataforma e ativo. Somar resultados entre moedas diferentes somente quando houver conversão documentada; até lá, apresentar totais separados por moeda.
6. Importador MT5, cobrança e conexões automáticas ficam fora do primeiro corte. Integrações futuras devem ser somente leitura e nunca usar senha de operação.

## Arquitetura

- **Next.js / Vercel:** um único projeto para o site público e a aplicação. Rotas públicas de marketing ficam sob o locale (`/[lang]/...`); a área privada fica sob `/{lang}/app/...`. Deploy preview e produção são ambientes distintos, mas nenhum deploy está autorizado por este documento.
- **Supabase Auth:** identidade, sessão e recuperação de sessão via cookies `@supabase/ssr`. A validação de identidade de páginas/dados privados ocorre no servidor; o Proxy pode atualizar cookies, mas não é a única barreira de autorização.
- **Supabase PostgreSQL:** tabelas da aplicação com `owner_id` ou relação verificável à conta do usuário e RLS habilitada. O papel `anon` não recebe acesso a dados privados. O papel `service_role` nunca é usado no browser nem para contornar RLS em operações comuns do diário.
- **Stripe:** integrar depois que planos, limites e condições comerciais forem definidos. Webhooks no servidor atualizam entitlement interno; Stripe não armazena nem autoriza acesso a registros de trades.
- **Importação:** preservar o comportamento de prévia local. Não armazenar o arquivo original por padrão; persistir os dados normalizados somente após login, revisão e autorização no servidor/RLS.

## Modelo de isolamento

`auth.users.id` identifica a pessoa. Cada registro de conta de trading pertence a exatamente um usuário. Lotes de importação e registros pertencem a uma conta; grupos manuais e seus membros também ficam limitados a uma conta no MVP. A chave de idempotência de um registro considera conta NexTool, plataforma, tipo de registro e ID de origem. O banco deve impor unicidade, não apenas o parser.

Toda tabela com dados do diário deve ter RLS e políticas explícitas para `SELECT`, `INSERT`, `UPDATE` e `DELETE`. Relações filhas precisam confirmar a propriedade da conta por meio de `auth.uid()` e impedir associações entre contas diferentes. A tela do diário existente continua sendo somente prévia até a integração posterior.

## Sequência e estado

1. **Verificar o projeto Supabase correto:** confirmar URL e chave publishable/anon, configuração de Auth (cadastro, confirmação de e-mail e URLs de retorno) e ambiente de teste. Nunca usar a chave `service_role` como chave pública.
2. **Implementação local concluída:** login/cadastro por e-mail/senha, sessão/callback, área privada e migração SQL com RLS foram adicionados ao repositório. A migração **não foi aplicada** a nenhum Supabase remoto.
3. **Próximo gate:** com chave e projeto confirmados, testar a migração em ambiente local/de teste e verificar isolamento com dois usuários distintos; só então conectar persistência ao parser MT4.
4. Validar importação/idempotência e diário com usuários piloto; adicionar métricas e MT5.
5. Definir planos e integrar Stripe; avaliar integrações read-only por último.

## Descoberta do repositório / pendências

Antes da implementação, `.env.example` documentava `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, mas não uma chave publishable/anon; o template agora inclui `SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`. A presença de uma publishable key no `.env.local` não foi confirmada. O CLI Supabase não está instalado. Uma tentativa de consulta somente-leitura à configuração remota foi bloqueada pelo guard do terminal; por isso, o estado atual do projeto remoto (Auth, URLs de retorno, confirmação de e-mail e RLS) permanece **não verificado**. Não expor nem reutilizar a service-role key no frontend. A autenticação local compila sem essa configuração, mas o fluxo real não pode ser exercitado até fornecer/configurar uma publishable/anon key e validar o projeto correto.

A migration `supabase/migrations/20261220000000_trading_journal_auth_and_rls.sql` define isolamento por `owner_id`, chaves estrangeiras compostas para impedir vínculos entre usuários/contas e RLS nas cinco tabelas do diário. O parser não foi conectado, nenhuma migration remota foi executada e nada foi publicado.

## Decisões ainda abertas

- Confirmação obrigatória de e-mail e método de recuperação de conta.
- Campos de corretora/conta exibidos ao usuário e limite do plano gratuito.
- Conversão de moedas, fonte de câmbio e regra de horário/fuso (não converter horários silenciosamente).
- Se um trade lógico poderá agrupar registros de contas de trading diferentes; no MVP, o agrupamento manual é dentro da mesma conta.
- Planos/preços e tratamento fiscal/comercial antes de integrar Stripe.
