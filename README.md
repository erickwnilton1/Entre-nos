# Entre Nós — Next.js + TypeScript

Aplicação Next.js com App Router. O conteúdo principal é definido de forma estática em `data/data.ts`. Os corações de presença são compartilhados entre dispositivos por meio do Supabase.

## Presença com coração
Crie um projeto no Supabase e execute `supabase/schema.sql` no SQL Editor. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com os dados do projeto. O nome antigo `NEXT_PUBLIC_SUPABASE_ANON_KEY` também é aceito. A lista de planos em “Enquanto isso” salva as marcações compartilhadas na tabela `away_checklist`. A página também registra visitas, botões acionados e alterações nessa lista em `while_away_activities`, avisando o Erick em tempo real. Selecione quem está usando em cada navegador; no navegador do Erick, permita notificações para receber avisos do sistema. Os avisos chegam enquanto “Enquanto isso” estiver aberto. Reinicie o servidor após configurar as variáveis.

O recurso não exige login: quem deixa um coração escolhe “Erick” ou “Rafaela”, e quem usa “Enquanto isso” também escolhe uma identificação. Como essas identidades não são verificadas, qualquer visitante com acesso ao site pode escolher qualquer opção. As atividades armazenam somente a ação e o horário. Em produção, configure as variáveis no provedor de hospedagem antes de gerar o build/redeploy.

## Requisitos
- Node.js 22.x
- pnpm

## Executar localmente
```bash
pnpm install
pnpm dev
```
Acesse http://localhost:3000

## Build e verificação de tipos
```bash
pnpm build
pnpm typecheck
```

## Publicar na Vercel
Importe o repositório na Vercel usando o preset **Next.js**. A configuração padrão detecta o comando `pnpm build`; o projeto fixa pnpm 11.9.0 e Node.js 22.x.

Antes do primeiro deploy de produção, em **Project Settings → Environment Variables**, adicione:

- `NEXT_PUBLIC_SUPABASE_URL`: Project URL do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable key do mesmo projeto.

Marque o ambiente **Production** (e também **Preview**/**Development** se precisar usar esses ambientes). Configure as variáveis antes do build e faça um novo deploy após alterá-las. O `.env.local` é apenas local e não é enviado pelo Git. Use a publishable key, nunca uma `service_role` ou outra chave secreta no prefixo `NEXT_PUBLIC_`. Execute também `supabase/schema.sql` no SQL Editor do Supabase para criar as tabelas e habilitar o Realtime.

## Estrutura
```text
app/
  globals.css
  layout.tsx
  page.tsx
components/
  gate/
  home/
  letters/
  memories/
  mural/
  shared/
  timeline/
  while-away/
  EntreNosApp.tsx
lib/
  supabase.ts
supabase/
  schema.sql
data/
  data.ts
next.config.ts
tsconfig.json
```

Cada serviço está organizado em sua pasta dentro de `components/`. O mapa usa tiles do OpenStreetMap, traça a rota entre as cidades configuradas e requer conexão à internet. Para adicionar fotos às memórias, salve os arquivos em `public/memories/` e informe o caminho `/memories/nome-da-foto.jpg` no campo `image` da memória correspondente em `data/data.ts`; as mesmas fotos também aparecem no carrossel da página inicial. Para alterar o conteúdo do app, edite esse arquivo e publique uma nova versão.
