# Sistema de Trade Marketing — SulMinas

Aplicação web completa para gestão de degustação, acompanhamento de **vendas informadas pelas promotoras**, controle de pontos de venda, monitoramento da concorrência, estoque/insumos, fotos e relatórios gerenciais em Excel e PDF.

## Stack
- **Frontend & APIs:** Next.js 15 (App Router) + TypeScript + Tailwind CSS
- **Banco de Dados, Storage de Fotos e Autenticação:** Supabase (PostgreSQL + RLS + Bucket privado `closing-photos` + Supabase Auth)
- **Gráficos e Exportação:** Recharts + SheetJS (`xlsx`) + Impressão/PDF
- **Hospedagem:** Vercel

---

## Como publicar na Vercel + Supabase (passo a passo)

### 1. Configurar o Supabase (gratuito)
1. Acesse [supabase.com](https://supabase.com) e crie um novo projeto (ex: `sulminas-trade-marketing`).
2. No menu lateral, vá em **SQL Editor** → **New query**, cole todo o conteúdo do arquivo `supabase/schema.sql` e clique em **Run**.
   - Isso cria automaticamente todas as tabelas, políticas de segurança (RLS), o bucket privado `closing-photos` e o cadastro inicial das **7 promotoras**, **3 redes**, **8 lojas** e **3 produtos Roseli** (sem vendas fictícias).
3. Crie o login da equipe administrativa:
   - Menu lateral **Authentication** → **Users** → **Add user** → **Create new user**.
   - Informe o e-mail e a senha da administração e marque **Auto Confirm User**.
   - Em **Authentication** → **Providers** → **Email**, desative *Allow new users to sign up* (cadastro público).
   - No **SQL Editor**, autorize esse usuário na tabela `admin_users` (troque pelo e-mail criado):
     ```sql
     insert into public.admin_users (user_id)
     select id from auth.users where email = 'admin@sulminas.com.br'
     on conflict do nothing;
     ```
4. Pegue suas chaves em **Project Settings** → **API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon / public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` *(nunca exponha no navegador!)*

### 2. Colocar a Logo Oficial da SulMinas
Salve o arquivo oficial da logo em:
```
public/logo-sulminas.png
```
*(Ou defina `NEXT_PUBLIC_LOGO_URL` com a URL da imagem oficial).*

### 3. Rodar localmente (opcional)
1. Copie `.env.example` para `.env.local` e preencha as 3 chaves do Supabase.
2. Execute:
```bash
npm install
npm run dev
```
- Formulário público das promotoras: `http://localhost:3000`
- Painel administrativo: `http://localhost:3000/admin`

### 4. Subir na Vercel
1. Suba esta pasta para um repositório no GitHub.
2. Na [Vercel](https://vercel.com), clique em **Add New Project** e importe o repositório.
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Clique em **Deploy**. Pronto!
   - Compartilhe o link raiz (`https://seu-projeto.vercel.app`) com as promotoras (sem login e sem senha).
   - A equipe administrativa acessa `https://seu-projeto.vercel.app/admin` com e-mail e senha criados no Supabase.
