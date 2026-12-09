# SVC Logvia — Sistema de Reserva e Controle de Veículos Corporativos

Projeto acadêmico (Curso Técnico, Projeto 6/8) para a Logvia Transportes e Armazenagem Ltda. (empresa fictícia).
O `SPEC.md` é a referência para o banco e para o app; partes marcadas com **[R]** foram reconstruídas e precisam ser conferidas com o documento original.

| Parte | Tecnologia |
|---|---|
| App | Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4 |
| Banco | PostgreSQL no **Neon**; regras de negócio no próprio banco (CHECKs, triggers, views) |
| Arquivos | Vercel Blob privado (CNH, fotos do checklist, cupons, anexos) |
| Hospedagem | Vercel (com cron diário) |
| Testes | Vitest + PGlite (PostgreSQL em WebAssembly, roda sem instalar nada) |

## Estrutura

```
app/(publico)   login, esqueci a senha, redefinir e trocar senha
app/(app)       telas T02–T12 (reservas, aprovações, alocação, portaria, veículos, condutores,
                abastecimentos, ocorrências, painel, setores, usuários, auditoria)
app/api         cron (rotinas diárias), arquivos privados, exportação CSV
lib             banco (db.ts), sessão (auth.ts), perfis e permissões (perfis.ts), validação
db              00_drop → 04_seed (SQL do banco)
docs/DER.md     diagrama, decisões, rastreabilidade, dicionário de dados e credenciais
docs/MANUAL.md  manual do usuário
tests           12 validações do banco + extras
```

## Rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
cp .env.example .env.local      # depois preencha SESSION_SECRET e CRON_SECRET
npm run db:setup                # cria o banco e os dados de teste
npm run dev                     # http://localhost:3000
```

**Sem `DATABASE_URL`** o app usa um PostgreSQL local (PGlite, pasta `.pglite`) e grava arquivos em `uploads/`. Dá para usar tudo sem conta no Neon. Para recriar o banco local: `npm run db:setup -- --local`.

Entre com qualquer usuário de teste usando a senha `Logvia@2026` (lista completa em `docs/DER.md`, seção 8):
`admin@`, `gestor@`, `gerente@`, `frota@`, `portaria@`, `fernanda@logvia.com.br`.

### Ligar no Neon

1. Crie um projeto em [neon.tech](https://neon.tech) (região São Paulo, se houver).
2. Em **Connect**, copie a string **Pooled connection**.
3. Cole em `DATABASE_URL=` no `.env.local`.
4. Rode `npm run db:setup`. Ele **apaga e recria** o schema `public` e carrega os dados de teste.

> Nunca faça commit do `.env.local`. Ele já está no `.gitignore`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` / `npm start` | build e servidor de produção |
| `npm test` | 12 validações do banco + extras (PGlite em memória) |
| `npm run lint` / `npm run typecheck` | ESLint e TypeScript |
| `npm run db:setup` | recria o banco (Neon se houver `DATABASE_URL`; senão PGlite) |
| `npm run db:hash -- "senha"` | gera o hash bcrypt de uma senha |
| `node scripts/dicionario.mjs` | gera o dicionário de dados a partir do banco |

## Publicar na Vercel

1. Suba o projeto para um repositório no GitHub (sem o `.env.local`).
2. Na Vercel: **Add New → Project** e importe o repositório (o framework Next.js é detectado sozinho).
3. Em **Settings → Environment Variables**, cadastre:
   - `DATABASE_URL`: string do Neon (ou use a integração Neon da Vercel, que preenche sozinha);
   - `SESSION_SECRET`: 32+ caracteres aleatórios;
   - `CRON_SECRET`: valor aleatório (a Vercel envia no cron);
   - `APP_URL`: a URL do site, ex. `https://svc-logvia.vercel.app`.
4. Em **Storage → Create → Blob**, crie um Blob Store e conecte ao projeto. Isso cria o `BLOB_READ_WRITE_TOKEN`. Sem ele, os envios de arquivo falham em produção com uma mensagem clara.
5. Rode `npm run db:setup` uma vez no seu computador, apontando para o mesmo `DATABASE_URL`.
6. Faça o deploy. O `vercel.json` agenda `/api/cron` todo dia às 06h (horário de Brasília).

### Limitações conhecidas

- **Cron diário**: o plano gratuito da Vercel só permite cron uma vez por dia. Por isso as rotinas ("Não compareceu" 1 h após a saída e o recálculo de autorização) também rodam quando as telas Início, Reservas e Portaria são abertas.
- **Tamanho do envio**: a Vercel limita cada envio a 4,5 MB. As fotos são comprimidas no navegador (até 1600 px, JPEG) antes de subir; PDFs grandes podem precisar ser reduzidos.
- **Recuperação de senha**: não há serviço de e-mail. O link de redefinição aparece no log do servidor (Vercel → Logs); o Administrador também pode gerar uma senha provisória na tela de Usuários.
- **Horas úteis da taxa de ocupação**: seg–sex, 08h–18h (suposição D8, a confirmar com o professor).
- **Mapa / GPS**: não fazem parte do escopo; a distância é informada pelo solicitante.

## Segurança

- Senhas com bcrypt; 5 tentativas erradas bloqueiam o login por 15 minutos.
- Sessão em cookie `httpOnly` assinado (HMAC), 8 h; o usuário e o perfil são conferidos no banco a cada requisição.
- Toda página e action checa o perfil no servidor (matriz da seção 4 em `lib/perfis.ts`).
- Arquivos ficam privados e só são entregues a usuários logados; a cópia da CNH, só ao Analista de frota, ao Administrador e ao próprio condutor.
- Toda gravação passa o usuário logado ao banco (`app.usuario_id`); sem ele, o banco recusa a operação. A auditoria é feita por trigger.
