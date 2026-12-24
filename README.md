# Vitta Odontologia — Sistema demonstrativo de clínica odontológica

Projeto demonstrativo para o portfólio de **Gabriel Suenaga**. A clínica, os
profissionais, os pacientes, os convênios e todos os dados são **fictícios**.
Nenhum dado real de saúde deve ser inserido nesta demonstração.

É um sistema completo do nicho, não só um site institucional:

- **Site + agendamento online**: tratamentos por benefício com duração, primeira
  consulta em passos, estrutura, profissionais, convênios, FAQ, localização e
  horários. Agendamento em etapas (tratamento → profissional ou primeiro
  disponível → data → horários livres) com disponibilidade calculada da agenda
  real: jornada do profissional, duração do tratamento, almoço, bloqueios e
  consultas ocupadas somem da grade — sem overbooking. Gera código da consulta,
  confirmação pelo WhatsApp (número demonstrativo `5544999999999`),
  gerenciar/remarcar/cancelar com código + telefone, lista de espera e
  pré-consulta opcional com aviso de demonstração/LGPD.
- **Área da clínica (admin demo, sem fricção)**: dashboard (hoje/semana,
  aguardando confirmação, ocupação, orçamentos, recebíveis, recalls, gráfico),
  agenda dia/semana por profissional e consultório com bloqueios e encaixe,
  fluxo de status da consulta com lembrete no WhatsApp e retorno/recall ao
  concluir, pacientes com histórico, **odontograma clicável de 32 dentes**
  ligado a plano de tratamento/orçamento (itens por dente/procedimento,
  desconto, parcelamento, aceite, exportar CSV/imprimir; concluir item
  atualiza o odontograma e gera recebível quando o plano ainda não gerou
  parcelas), tratamentos com duração e orientações pré/pós, profissionais,
  horários e bloqueios, financeiro com parcelas e registro de pagamentos,
  retornos/recall, convênios, relatórios com exportação CSV e configurações
  da clínica e das regras de agendamento/cancelamento.

## Arquitetura da demonstração pública

- **Stack**: Next.js (App Router) + TypeScript + Tailwind CSS.
- **Banco (Supabase) em leitura**: tratamentos, profissionais e
  configurações são lidos do mesmo projeto Supabase do Brasa Burger, das
  tabelas com prefixo `vitta_` (`lib/supabase.ts`, REST com `fetch`, sem
  SDK). Se o banco estiver vazio/fora do ar ou o SQL ainda não tiver sido
  rodado, o site segue com o seed local sem quebrar. URL e publishable key
  (pública por design, protegida pelo RLS) são padrão no código;
  `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  sobrescrevem. A service_role/secret key nunca entra no navegador.
- **Banco (Supabase) em escrita pública controlada**
  (`lib/supabase-booking.ts`): confirmar agendamento online grava em
  `vitta_appointments` (insert controlado pelo RLS; conflito de horário do
  índice único por profissional/consultório volta como pedido de outro
  horário; sem conexão, o site avisa que NÃO agendou e oferece o WhatsApp
  demonstrativo — nunca finge sucesso). Lista de espera grava em
  `vitta_waitlist`. "Minha consulta" busca/cancela no banco pelas RPCs
  `vitta_get_appointment` / `vitta_cancel_appointment` (código + telefone),
  sem leitura direta da tabela; consulta gravada online cancela no banco
  antes de refletir localmente e, para remarcar, o caminho é cancelar e
  agendar de novo (ou WhatsApp).
- **Restante na sandbox**: pacientes, agenda do admin, planos, financeiro e
  recalls ainda vivem em `localStorage` (chave
  `vitta-odontologia-demo-v1`), com seed fictício e botão **"Restaurar
  dados da demonstração"** no admin. Edições do admin em
  tratamentos/profissionais/configurações são locais nesta fase e voltam
  ao conteúdo do banco na próxima abertura.
- O admin é aberto de propósito, rotulado como demonstração, para o visitante
  do portfólio explorar o sistema. Não há login real nesta versão.

### Estrutura

```
app/          layout, estilos globais e página (site x admin, estado, toast)
components/   Site.tsx (institucional + agendamento + gerenciar consulta)
              Admin.tsx (dashboard, agenda, consultas, pacientes/odontograma,
                         tratamentos, equipe, financeiro, recall, convênios,
                         relatórios, configurações)
              ui.tsx (componentes e estilos compartilhados)
lib/          types.ts (modelo de dados), seed.ts (dados fictícios),
              supabase.ts (leitura vitta_* do banco + mapeamento),
              supabase-booking.ts (escrita pública: agendamento, lista de
              espera, consultar/cancelar por RPC),
              utils.ts (disponibilidade, conflitos, datas, moeda, CSV)
supabase/     vitta.sql (tabelas vitta_* + RLS + seed demo, aditivo)
```

## Como rodar localmente

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Para testar o fluxo de paciente, agende uma
avaliação; para testar "Minha consulta" sem agendar, use o código
`VT-DEMO03` com o telefone `44988880004`. A área da clínica fica no botão
"Área da clínica (demo)".

Build de produção:

```bash
npm run build
npm run start
```

## Como publicar na Vercel

1. Suba esta pasta para um repositório próprio no GitHub
   (ex.: `vitta-odontologia-demo`).
2. Na Vercel, **Add New → Project**, importe o repositório. O framework
   Next.js é detectado automaticamente; não é preciso variável de ambiente
   nenhuma para a demonstração.
3. Deploy. Cada push na branch principal gera um novo deploy.
4. Opcional: troque o WhatsApp demonstrativo em **Admin → Configurações**
   (vale só para a sua sandbox) ou no seed (`lib/seed.ts`,
   `settings.whatsapp`) para o número comercial que deve receber os testes
   dos visitantes do portfólio.

## Banco de dados (Supabase) — estado e o que falta ligar

Já ligado: `supabase/vitta.sql` foi rodado no projeto compartilhado com o
Brasa (tabelas `vitta_*`, sem tocar nas do outro sistema); o site lê
tratamentos/profissionais/configurações do banco e grava agendamento
online, lista de espera e cancelamento (RPC código + telefone) — ver
"Arquitetura da demonstração pública" acima.

O que falta para 100%:

1. **Supabase Auth** para a equipe (recepção/dentista/admin em
   `vitta_profiles`; perfil novo nasce `pendente` e o admin promove) e
   fechamento do admin demo aberto.
2. **Admin gravando no banco**: pacientes, agenda da recepção, planos,
   financeiro, recalls e catálogo editados pela equipe logada, com a
   agenda em tempo real (Realtime já previsto no SQL) e disponibilidade
   validada no servidor também para encaixes da recepção.

> **LGPD**: enquanto a demo pública estiver aberta, **não insira paciente
> real** — nem no site, nem no banco. Dado de saúde só entra com login da
> equipe, autorização no servidor e as medidas do caminho de produção.

## Caminho de produção (clínica real)

Esta sandbox **não** é o sistema de uma clínica de verdade. Para produção:

1. **Banco de dados no servidor** (ex.: PostgreSQL/Supabase) com as entidades
   de `lib/types.ts` como tabelas e a disponibilidade/conflito validados no
   servidor, dentro de transação, para impedir overbooking de verdade.
2. **Login com perfis** (recepção, dentista, administrador) e **autorização
   verificada no servidor** em cada leitura e mutação — nunca confiar só na
   interface. Dados de pacientes, pré-consulta, odontograma e financeiro são
   sensíveis e não podem ficar acessíveis a qualquer visitante.
3. **LGPD para dados de saúde**: base legal e consentimento, finalidade
   definida, minimização (coletar só o necessário), controle de acesso,
   registro de acessos (auditoria), retenção e descarte, direitos do titular
   e plano de resposta a incidentes. A pré-consulta desta demo é enxuta e
   rotulada justamente por isso.
4. Lembretes automáticos (WhatsApp oficial/e-mail), confirmação com link
   assinado, backups, monitoramento e termos/privacidade publicados.

## Limitações conhecidas da demo

- Estado por navegador: limpar o `localStorage` ou trocar de aparelho volta
  ao seed; não há sincronização entre recepção e paciente em aparelhos
  diferentes (na mesma sandbox, site e admin compartilham os dados).
- Fotos ilustrativas do Unsplash; profissionais representados por iniciais,
  sem registro profissional (CRO) inventado.
- Sem depoimentos, número de pacientes como prova social, antes/depois ou
  promessa de resultado de tratamento — por decisão de credibilidade.
