# Minhas Contas — como colocar no ar (100% grátis)

Este é o sistema "irmão" para as contas pessoais. Ele é **separado** do sistema do escritório:
tem o próprio banco de dados, o próprio repositório e o próprio endereço. Nada se mistura.

Seções do menu: **Home, Contas a Pagar, Pagamentos, Família, Usuários, Backups, Backup Sistema.**

Siga esta ordem, exatamente como está escrito.

---

## PARTE 1 — Criar o banco de dados novo (Supabase)

1. Entre em **https://supabase.com** (a mesma conta que você já usa).
2. Clique em **"New project"**.
3. Nome: `minhas-contas` (ou outro). Crie uma senha para o banco e **anote**.
4. Região: **South America (São Paulo)**. Clique em **"Create new project"** e espere 1-2 minutos.
5. Menu da esquerda → **"SQL Editor"** → **"New query"**.
6. Abra o arquivo **`supabase-setup.sql`**, copie **tudo**, cole na tela e clique em **"Run"**. Deve aparecer mensagem de sucesso.
7. Menu da esquerda → **"Project Settings"** (engrenagem) → **"API"**. Anote 3 coisas:
   - **Project URL**
   - chave **anon public**
   - chave **service_role** (secreta — não mostre pra ninguém)

## PARTE 2 — Criar o seu usuário administrador

1. No Supabase: **"Authentication"** → **"Users"** → **"Add user"** → **"Create new user"**.
2. Digite seu e-mail e uma senha. Marque a opção de confirmar o e-mail automaticamente, se aparecer. Clique em criar.
3. Menu da esquerda → **"Table Editor"** → tabela **`profiles`**.
4. Na linha do seu e-mail, clique na célula **`role`**, apague `visualizante` e escreva **`admin`**. Salve.
5. (Opcional) Na coluna **`nome`**, escreva seu nome — ele aparece na mensagem de boas-vindas.

Os próximos usuários você cadastra direto pelo site, na seção **Usuários**.

## PARTE 3 — Colocar o código no GitHub

1. Em **https://github.com** → **"+"** → **"New repository"**.
2. Nome: `minhas-contas`. Clique em **"Create repository"**.
3. Clique em **"uploading an existing file"**.
4. Arraste **todos os arquivos e pastas** deste projeto (descompacte o zip antes), incluindo as pastas `components`, `lib`, `pages`, `styles`.
5. Clique em **"Commit changes"**.

## PARTE 4 — Publicar na Vercel

1. Em **https://vercel.com** → **"Add New..."** → **"Project"**.
2. Escolha o repositório `minhas-contas` → **"Import"**.
3. Em **"Environment Variables"**, adicione **três** variáveis:
   - `NEXT_PUBLIC_SUPABASE_URL` → o **Project URL**
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → a chave **anon public**
   - `SUPABASE_SERVICE_ROLE_KEY` → a chave **service_role**
4. Clique em **"Deploy"** e espere. O endereço que aparecer é o do seu sistema.

Pronto: entre com o e-mail e a senha do administrador.

---

## O que o sistema tem

- **Home** — boas-vindas (1 vez por semana), avisos de contas que vencem nos próximos 7 dias ou venceram há até 5 dias sem pagar, e um lembrete livre por usuário: todos veem o texto de todos, mas só o autor edita ou apaga o seu.
- **Contas a Pagar** — igual ao sistema do escritório: ano/mês, legenda de status, recorrência mensal, totais, linhas "pago" em azul claro e "não pago" em cinza claro, ícones de lápis (editar) e lixeira (apagar), e a coluna "Visualizar", que esconde contas só na tela (menu: Desabilitar / Exibir todos).
- **Pagamentos** — gerado sozinho a partir das contas com status "pago"; busca por mês ou por período; relatório CSV.
- **Família** — cadastro dos membros do grupo familiar: CPF, RG, passaporte, CNH, título de eleitor, cartão SUS, celulares, tipo sanguíneo, plano de saúde e carteirinha, alergias e medicamentos, com fotos/PDFs dos documentos anexados. Avisa quando passaporte, CNH ou plano estão vencidos ou perto de vencer.
- **Usuários** — cadastrar, editar, redefinir senha e apagar (só admin).
- **Backups** — um PDF por mês de Contas a Pagar, atualizado automaticamente a cada alteração (só admin). Botão para gerar todos os meses de uma vez.
- **Backup Sistema** — explicação de como guardar o código e os dados (só admin).

## Níveis de acesso

- **Administrador**: tudo, inclusive Usuários, Backups e Backup Sistema.
- **Operador**: Home, Contas a Pagar, Pagamentos e Família (cadastra, edita e apaga).

## Se algo der errado

- Tela com erro de build: Vercel → **Deployments** → clique no deployment → **Logs**.
- O arquivo `supabase-setup.sql` é só da instalação inicial. Mudanças posteriores vêm em arquivos `supabase-atualizacao-XX.sql`, que se rodam uma vez cada, em ordem.
- Cadastrar usuário dá erro de "chave não configurada": confira a variável `SUPABASE_SERVICE_ROLE_KEY` na Vercel e faça **Redeploy**.
