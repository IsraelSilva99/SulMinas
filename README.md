# Sistema de Trade Marketing — SulMinas

Aplicação web full-stack para gestão das ações de degustação e Trade Marketing da **SulMinas Alimentos**. Substitui formulários manuais por uma plataforma integrada onde **demonstradoras** enviam fechamentos diários pelo celular (sem login) e a **equipe administrativa** acompanha vendas informadas, desempenho por loja/rede/produto, inteligência competitiva, estoque/ocorrências, evidências fotográficas e relatórios em Excel e PDF.

---

## 1. Arquitetura e Stack

| Camada | Tecnologia | Função |
|---|---|---|
| **Frontend & APIs** | Next.js 15 (App Router) + React 19 + TypeScript | Interface responsiva (mobile-first no formulário, desktop/mobile no painel) e API Routes server-side |
| **Estilização & Gráficos** | Tailwind CSS 4 + Recharts + Lucide Icons | Identidade visual SulMinas (Azul/Branco/Amarelo/Vermelho) e gráficos interativos |
| **Banco de Dados** | Supabase (PostgreSQL) | Persistência relacional com constraints de negócio e Row Level Security (RLS) |
| **Autenticação** | Supabase Auth + tabela `admin_users` | Sessão segura por cookies HTTP (`@supabase/ssr`) exclusiva para administradores |
| **Armazenamento de Fotos** | Supabase Storage (bucket privado `closing-photos`) | Imagens comprimidas no cliente e enviadas via Signed Upload URLs |
| **Validação & Testes** | Zod + Vitest | Validação estrita no servidor + testes unitários de regras de cálculo e auditoria estática de segurança |
| **Relatórios** | ExcelJS (`.xlsx`) + Impressão/PDF | Exportação multi-abas com cabeçalhos estilizados e relatório executivo imprimível |
| **Hospedagem** | Vercel | Deploy contínuo via GitHub com HTTPS obrigatório |

### Fluxo de Dados

```text
[Celular da Demonstradora (sem login)]
   ├─ GET  /                        → Carrega apenas listas ativas (demonstradoras, lojas, produtos)
   ├─ POST /api/public/upload-url   → Gera Signed Upload URL (bucket privado, validação MIME/tamanho)
   ├─ PUT  Supabase Storage         → Upload direto da imagem comprimida (não trafega binário na Vercel)
   └─ POST /api/public/closings     → Valida tudo com Zod (server-side) e grava via service_role

[Painel Administrativo (/admin)]
   ├─ Middleware + requireAdminUser() → Valida sessão Supabase Auth + vínculo em public.admin_users
   ├─ GET  /api/admin/bootstrap       → Retorna dados + Signed URLs temporárias (1h) para fotos
   └─ POST/PATCH/DELETE /api/admin/*  → Operações CRUD + gravação obrigatória em public.audit_logs
```

---

## 2. Camadas de Segurança (Documentação para Auditoria)

### 2.1 Controle de Acesso e Separação de Privilégios
- **Área Pública (`/`):** projetada exclusivamente para **envio (write-only)**. Não consulta nem expõe nenhum fechamento, foto ou métrica armazenada. A checagem de possível duplicidade retorna apenas um aviso booleano genérico (sem expor dados do envio anterior).
- **Identidade na Área Pública:** por requisito operacional, demonstradoras não possuem login/senha; portanto, o nome selecionado na lista **não é tratado como identidade autenticada** pelo sistema.
- **Área Administrativa (`/admin` e `/api/admin/*`):** protegida em **três camadas**:
  1. **Middleware (`src/middleware.ts`):** redireciona requisições sem sessão válida em `/admin/*` para `/admin/login`.
  2. **Revalidação Server-Side (`requireAdminUser()` em `src/lib/supabase/server.ts`):** além de validar o JWT no Supabase Auth (`auth.getUser()`), consulta a tabela `public.admin_users`. Qualquer conta criada fora dessa tabela é recusada (`401`).
  3. **Row Level Security (RLS) no PostgreSQL:** habilitada em **100% das 10 tabelas** (`admin_users`, `promoters`, `chains`, `stores`, `products`, `closings`, `closing_product_sales`, `closing_competitors`, `closing_photos`, `audit_logs`).
     - A role `anon` **não possui nenhuma policy** (leitura e escrita bloqueadas diretamente no banco).
     - Todas as policies `authenticated` exigem `private.is_admin()`.
     - A função `private.is_admin()` (`SECURITY DEFINER`, `search_path = public`) fica isolada no schema `private` (não exposto via PostgREST `/rest/v1/rpc`), com `EXECUTE` revogado de `PUBLIC`/`anon`.

### 2.2 Isolamento de Credenciais
- `SUPABASE_SERVICE_ROLE_KEY` é utilizada **exclusivamente no servidor** (`src/lib/supabase/admin.ts`) para rotas de escrita pública e consultas administrativas previamente autorizadas.
- Nunca é prefixada com `NEXT_PUBLIC_` e **nunca é importada por componentes `'use client'`** (verificado automaticamente em `src/lib/__tests__/security.test.ts`).
- `.env.local` está listado no `.gitignore`; o repositório contém apenas `.env.example` sem segredos.

### 2.3 Proteção de Uploads e Fotos (Bucket Privado)
- O bucket `closing-photos` é **privado** (`public = false`), com limite de **5 MB por arquivo** e whitelist de MIME types (`image/jpeg`, `image/png`, `image/webp`, `image/heic`).
- O upload público ocorre via **Signed Upload URL** gerada por `POST /api/public/upload-url` (com rate limit por IP e validação de tipo/tamanho).
- No fechamento (`POST /api/public/closings`), o servidor valida o `storage_path` contra **path traversal** (`..`), prefixo da sessão (`uploads/<sessionId>/`) e expressão regular estrita.
- No painel admin, fotos só são exibidas por **Signed URLs com expiração de 1 hora** (`createSignedUrls`), geradas apenas após `requireAdminUser()`.
- Ao excluir um fechamento no painel admin, os arquivos correspondentes também são removidos do Supabase Storage.

### 2.4 Validação, Anti-Spam e Tratamento de Erros
- **Validação dupla:** validação de UX no cliente + validação obrigatória com **Zod** no servidor (`POST /api/public/closings`, `POST /api/public/upload-url` e todas as rotas `/api/admin/*`).
- **Constraints no banco de dados:** `exit_time > entry_time`, `clients_bought_after_tasting <= clients_tasted`, atraso exige motivo, produto trabalhado exige quantidade e preço, produto não trabalhado proíbe ambos, e valores numéricos negativos são rejeitados no próprio PostgreSQL.
- **Anti-spam:** campo honeypot invisível + rate limit por IP em memória nas rotas públicas.
- **Erros sem vazamento:** falhas internas de banco são registradas apenas nos logs do servidor (`console.error`); o cliente recebe mensagens genéricas e amigáveis, sem expor nomes de tabelas, colunas ou stack traces.

### 2.5 Headers HTTP de Segurança (`next.config.ts`)
Todas as respostas incluem:
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY` (proteção contra clickjacking)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(), microphone=()`
- `X-Robots-Tag: noindex, nofollow` + `robots: { index: false, follow: false }` (evita indexação do sistema interno em buscadores)
- `Cache-Control: no-store, no-cache, must-revalidate, private` em todas as rotas `/api/admin/*`

### 2.6 Trilha de Auditoria (`audit_logs`)
Toda criação, edição, ativação/desativação (demonstradoras, lojas, produtos) e edição/exclusão de fechamentos grava automaticamente em `public.audit_logs` o e-mail do administrador, ação, entidade, ID e detalhes da alteração.

### 2.7 Privacidade e LGPD
- Coleta restrita ao estritamente necessário para a operação de Trade Marketing.
- Fotos de demonstradoras em ponto de venda configuram dado pessoal: ficam restritas a bucket privado com acesso exclusivo a administradores autorizados e são removidas do Storage quando o fechamento correspondente é excluído.
- Recomenda-se manter desativada a opção *Allow new users to sign up* no Supabase Auth e ativar *Leaked Password Protection* nas configurações de Auth do Supabase (quando disponível no plano).

### 2.8 Gestão de Dependências
- Não há uso de `dangerouslySetInnerHTML` nem `eval()` em nenhum arquivo de código (validado em teste automatizado).
- A biblioteca `exceljs` é utilizada exclusivamente no navegador do administrador para **gerar/escrever** relatórios `.xlsx` (nunca para ler ou descompactar arquivos externos), mitigando avisos transitivos de leitura ZIP (`unzipper`).

---

## 3. Regras de Cálculo e Integridade dos Dados

Implementadas como funções puras em `src/lib/analytics.ts` e cobertas por testes unitários:
- Todos os resultados são explicitamente rotulados como **"Vendas informadas pelas demonstradoras"**.
- Campos vazios são gravados como `NULL` (nunca convertidos automaticamente para `0`) e exibidos como **"Sem dados"** com indicação da base de fechamentos utilizada.
- **Produto "Não trabalhado"** é ignorado nos cálculos e não conta como venda zero; **quantidade `0` em produto trabalhado** é válida e contabilizada.
- **Média por hora:** calculada de forma ponderada (`total vendido ÷ soma das horas trabalhadas`), nunca como média das médias.
- **Conversão:** `clientes que compraram após experimentar ÷ clientes que experimentaram × 100` (retorna *"Sem dados"* se base = 0).
- **Concorrência:** diferenças em R$ e % só são calculadas entre produtos equivalentes (mesmo produto Roseli vinculado e gramatura compatível); preço/kg só é calculado quando a gramatura é informada.
- Copos/bisnagas usados na degustação **nunca** são somados às unidades vendidas, e valores monetários (R$) nunca são somados com unidades.

---

## 4. Estrutura do Projeto

```text
├── supabase/
│   └── schema.sql                       # Schema completo (tabelas, constraints, private.is_admin(), RLS, Storage e seed)
├── src/
│   ├── middleware.ts                    # Proteção de rotas /admin/*
│   ├── app/
│   │   ├── page.tsx                     # Área pública das demonstradoras (SSR do catálogo ativo)
│   │   ├── admin/
│   │   │   ├── login/page.tsx           # Login administrativo (Supabase Auth)
│   │   │   └── page.tsx                 # Painel administrativo protegido
│   │   └── api/
│   │       ├── public/                  # catalog, upload-url (Signed URL) e closings (write-only)
│   │       └── admin/                   # bootstrap, promoters, stores, products e closings/[id]
│   ├── components/
│   │   ├── public/PromoterForm.tsx      # Formulário em 7 etapas + conferência + rascunho local + câmera/galeria
│   │   └── admin/                       # 8 abas: Visão Geral, Demonstradoras, PDVs, Produtos, Concorrência, Estoque, Relatórios, Configurações
│   ├── lib/
│   │   ├── analytics.ts                 # Motor de cálculos puros
│   │   ├── format.ts                    # Formatadores pt-BR e constantes
│   │   ├── imageCompression.ts          # Compressão de fotos no navegador
│   │   ├── supabase/                    # client.ts (browser), server.ts (SSR + requireAdminUser), admin.ts (server-only)
│   │   └── __tests__/                   # Testes unitários de métricas e auditoria estática de segurança
│   └── types/database.ts                # Tipagem TypeScript estrita
├── next.config.ts                       # Headers de segurança HTTP
└── vitest.config.ts                     # Configuração dos testes automatizados
```

---

## 5. Como Rodar e Publicar

### 5.1 Configurar o Supabase
1. Crie um projeto no [Supabase](https://supabase.com) (região São Paulo).
2. No **SQL Editor**, execute o conteúdo completo de `supabase/schema.sql`.
3. Em **Authentication → Providers → Email**, desative *Allow new users to sign up*.
4. Em **Authentication → Users**, crie o usuário administrativo (marcando *Auto Confirm User*) e autorize-o no **SQL Editor**:
   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'seu-email-admin@empresa.com'
   on conflict do nothing;
   ```
5. Copie as chaves em **Project Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(somente no servidor)*

### 5.2 Rodar Localmente e Executar Testes
```bash
cp .env.example .env.local   # preencha as 3 variáveis do Supabase
npm install
npm test                     # executa testes de regras de cálculo + auditoria estática de segurança
npm run typecheck            # validação TypeScript estrita
npm run build                # build de produção
npm run dev                  # servidor local com Turbopack (http://localhost:3000)
```

### 5.3 Deploy na Vercel
1. Importe o repositório na [Vercel](https://vercel.com).
2. Configure as 3 variáveis de ambiente (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Faça o deploy. O link raiz (`/`) é o formulário das demonstradoras e `/admin` é o painel restrito.
