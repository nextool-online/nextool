# NexTool Trading Journal — produto e arquitetura (MVP)

**Estado:** implementação local do Diário Trading e do fluxo de importação em andamento; a migração ainda não foi aplicada no Supabase remoto e a prévia precisa de validação real.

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
- **Importação:** preservar a prévia local. Na área autenticada, após revisão e clique explícito, enviar o HTML a um bucket privado com limite de 10 MiB e gravar metadados/tickets normalizados atomicamente; sem migration ou autenticação válidas, não afirmar sucesso.

## Modelo de isolamento

`auth.users.id` identifica a pessoa. Cada registro de conta de trading pertence a exatamente um usuário. Lotes de importação e registros pertencem a uma conta; grupos manuais e seus membros também ficam limitados a uma conta no MVP. A chave de idempotência de um registro considera conta NexTool, plataforma, tipo de registro e ID de origem. O banco deve impor unicidade, não apenas o parser.

Toda tabela com dados do diário deve ter RLS e políticas explícitas para `SELECT`, `INSERT`, `UPDATE` e `DELETE`. Relações filhas precisam confirmar a propriedade da conta por meio de `auth.uid()` e impedir associações entre contas diferentes. O workspace autenticado contém o fluxo de importação e o relatório, mas depende da migração Trading e da validação de preview para uso com dados reais.

## Sequência e estado

1. **Verificar o projeto Supabase correto:** confirmar URL/chave pública de Trading, Auth e URLs de retorno; nunca usar `service_role` no browser.
2. **Implementação local:** login/cadastro, área autenticada, upload direto a bucket privado, RPC de importação e relatório de performance estão implementados. A migração não foi aplicada remotamente.
3. **Validação local:** a migration foi executada em PostgreSQL 16 descartável com dois usuários simulados; isolamento de tabelas/arquivos, bloqueio anônimo e deduplicação passaram. Isso não prova o estado do Supabase remoto.
4. **Próximo gate:** aplicar a migration apenas no projeto Trading de Preview, testar importação/download/relatório com usuário de teste e conferir isolamento antes de tratar a feature como pronta.
5. Validar com usuários piloto; adicionar métricas e MT5; definir planos e avaliar Stripe depois.

## Descoberta do repositório / pendências

As variáveis Trading usam prefixo `TRADING_SUPABASE_*`, separado da configuração compartilhada com outros produtos. A prévia tem configuração de ambiente conhecida, mas o valor efetivo das URLs de confirmação/retorno não foi revalidado nesta etapa. O estado remoto de Auth/RLS e a aplicação da migration permanecem pendentes. Não expor a service-role key no frontend.

A migration `supabase/migrations/20261220000000_trading_journal_auth_and_rls.sql` define tabelas, chaves estrangeiras compostas, RLS de proprietário, bucket privado de HTML e uma função `SECURITY INVOKER` para persistência transacional. `supabase/tests/trading_journal_rls.sql` passou em PostgreSQL 16 descartável com dois usuários simulados; essa evidência é local e não valida Supabase remoto. A feature não foi publicada nem testada com um import real na prévia.

## Decisões ainda abertas

- Confirmação obrigatória de e-mail e método de recuperação de conta.
- Campos de corretora/conta exibidos ao usuário e limite do plano gratuito.
- Conversão de moedas, fonte de câmbio e regra de horário/fuso (não converter horários silenciosamente).
- Se um trade lógico poderá agrupar registros de contas de trading diferentes; no MVP, o agrupamento manual é dentro da mesma conta.
- Planos/preços e tratamento fiscal/comercial antes de integrar Stripe.
