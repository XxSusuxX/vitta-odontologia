-- =====================================================================
-- Vitta Odontologia — tabelas da clínica no Supabase EXISTENTE do Gabriel
-- =====================================================================
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez: tudo usa IF NOT EXISTS / ON CONFLICT.
--
-- IMPORTANTE: este é o MESMO projeto Supabase do Brasa Burger, que já tem
-- tabelas de outro sistema (products/categories/orders de salgados).
-- Este script NÃO toca nelas: todas as tabelas da clínica têm prefixo
-- `vitta_` e nada existente é apagado, renomeado ou alterado.
--
-- O que este script faz:
--   1. Cria as tabelas vitta_* (tratamentos, profissionais, consultórios,
--      pacientes, consultas, lista de espera, planos/orçamentos com itens
--      do odontograma em jsonb, recebíveis, recalls, convênios,
--      configurações, bloqueios e perfis de acesso).
--   2. Liga o RLS: leitura pública SÓ de tratamentos, profissionais e
--      configurações (site institucional). Paciente agenda online com
--      insert controlado, sem ler dados de ninguém; consultar/cancelar a
--      própria consulta é pela função RPC com código + telefone.
--      Dados clínicos/financeiros: só equipe logada (vitta_profiles).
--   3. Coloca vitta_appointments no Realtime (agenda atualiza na hora).
--   4. Semeia tratamentos/profissionais/convênios/configurações FICTÍCIOS
--      da demonstração (rotulados demonstrativos), sem sobrescrever nada.
--
-- LGPD: não insira paciente real enquanto a demo pública estiver aberta.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) Tabelas
--    IDs em texto ('prof1', 'trat-implante'…) para casar com o site;
--    registros novos ganham UUID em texto automaticamente.
-- ---------------------------------------------------------------------

create table if not exists public.vitta_chairs (
  id text primary key,
  name text not null,
  sort_order int not null default 0
);

create table if not exists public.vitta_professionals (
  id text primary key,
  name text not null,
  specialty text not null default '',
  chair_id text references public.vitta_chairs(id),
  active boolean not null default true,
  work_days int[] not null default '{1,2,3,4,5}',
  start_time time not null default '08:00',
  end_time time not null default '18:00',
  lunch_start time not null default '12:00',
  lunch_end time not null default '13:30',
  color text not null default '#217a6d',
  sort_order int not null default 0
);

create table if not exists public.vitta_treatments (
  id text primary key,
  name text not null,
  category text not null default 'Clínica geral',
  benefit text not null default '',
  description text not null default '',
  duration_min int not null default 45 check (duration_min >= 10),
  price_from numeric(10,2) not null default 0 check (price_from >= 0),
  active boolean not null default true,
  online_booking boolean not null default true,
  professional_ids text[] not null default '{}',
  pre_care text not null default '',
  post_care text not null default '',
  recall_months int not null default 6,
  sort_order int not null default 0
);

create table if not exists public.vitta_insurance_plans (
  id text primary key,
  name text not null,
  active boolean not null default true,
  notes text not null default '',
  covered_treatment_ids text[] not null default '{}'
);

-- Pacientes: dado clínico sensível (LGPD). odontogram guarda a condição
-- por dente, ex.: {"36":"implante","24":"carie"}.
create table if not exists public.vitta_patients (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text not null default '',
  email text not null default '',
  insurance_id text references public.vitta_insurance_plans(id),
  notes text not null default '',
  alerts text not null default '',
  odontogram jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.vitta_appointments (
  id text primary key default gen_random_uuid()::text,
  code text unique not null,
  patient_id text references public.vitta_patients(id) on delete set null,
  patient_name text not null,
  phone text not null,
  treatment_id text not null references public.vitta_treatments(id),
  professional_id text not null references public.vitta_professionals(id),
  chair_id text references public.vitta_chairs(id),
  date date not null,
  start_min int not null check (start_min >= 0 and start_min < 1440),
  duration_min int not null default 45 check (duration_min >= 10),
  status text not null default 'agendada'
    check (status in ('agendada','confirmada','aguardando','em_atendimento','concluida','cancelada','faltou')),
  source text not null default 'online'
    check (source in ('online','recepcao','encaixe')),
  insurance_id text references public.vitta_insurance_plans(id),
  first_visit boolean not null default false,
  reason text not null default '',
  pre_consult jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Anti-overbooking básico: mesmo profissional (ou consultório) não pode
-- ter duas consultas ativas começando no mesmo horário. A validação fina
-- de sobreposição por duração continua na aplicação/servidor.
create unique index if not exists vitta_appointments_prof_slot
  on public.vitta_appointments (professional_id, date, start_min)
  where status not in ('cancelada','faltou');
create unique index if not exists vitta_appointments_chair_slot
  on public.vitta_appointments (chair_id, date, start_min)
  where chair_id is not null and status not in ('cancelada','faltou');

create table if not exists public.vitta_waitlist (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text not null,
  treatment_id text not null references public.vitta_treatments(id),
  professional_id text references public.vitta_professionals(id),
  preferred_date date,
  period text not null default 'qualquer'
    check (period in ('manha','tarde','qualquer')),
  status text not null default 'aguardando'
    check (status in ('aguardando','contatado','agendado','removido')),
  created_at timestamptz not null default now()
);

-- Plano de tratamento/orçamento: itens (dente, procedimento, preço,
-- status) em jsonb, no mesmo formato do site.
create table if not exists public.vitta_treatment_plans (
  id text primary key default gen_random_uuid()::text,
  patient_id text not null references public.vitta_patients(id) on delete cascade,
  title text not null default '',
  status text not null default 'rascunho'
    check (status in ('rascunho','apresentado','aprovado','em_execucao','concluido')),
  discount_pct numeric(5,2) not null default 0,
  installments int not null default 1,
  accepted_at timestamptz,
  receivables_generated boolean not null default false,
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table if not exists public.vitta_receivables (
  id text primary key default gen_random_uuid()::text,
  patient_id text not null references public.vitta_patients(id) on delete cascade,
  plan_id text references public.vitta_treatment_plans(id) on delete set null,
  description text not null default '',
  amount numeric(10,2) not null default 0,
  due_date date not null,
  status text not null default 'aberto' check (status in ('aberto','pago')),
  paid_at date,
  method text,
  installment_label text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.vitta_recalls (
  id text primary key default gen_random_uuid()::text,
  patient_id text not null references public.vitta_patients(id) on delete cascade,
  type text not null default '',
  due_date date not null,
  status text not null default 'pendente'
    check (status in ('pendente','contatado','agendado','concluido')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Bloqueios de agenda (curso, folga, manutenção do consultório…).
create table if not exists public.vitta_blocks (
  id text primary key default gen_random_uuid()::text,
  professional_id text references public.vitta_professionals(id) on delete cascade,
  chair_id text references public.vitta_chairs(id) on delete cascade,
  date date not null,
  start_min int not null,
  end_min int not null,
  reason text not null default ''
);

-- Configurações da clínica em linha única (id = 1), JSON no formato do
-- Settings do site (horários, WhatsApp, regras de agendamento…).
create table if not exists public.vitta_settings (
  id int primary key check (id = 1),
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.vitta_settings (id) values (1) on conflict (id) do nothing;

-- Perfis de acesso da equipe, ligados ao Supabase Auth.
-- Todo mundo nasce 'pendente' (sem acesso a dado clínico); o admin
-- promove para 'recepcao', 'dentista' ou 'admin'. A trava abaixo impede
-- auto-promoção.
create table if not exists public.vitta_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  role text not null default 'pendente'
    check (role in ('pendente','recepcao','dentista','admin')),
  professional_id text references public.vitta_professionals(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2) Helpers de acesso + trava anti-auto-promoção
-- ---------------------------------------------------------------------
create or replace function public.vitta_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.vitta_profiles where id = auth.uid();
$$;

create or replace function public.vitta_is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.vitta_role() in ('recepcao','dentista','admin'), false);
$$;

create or replace function public.vitta_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.vitta_role() = 'admin', false);
$$;

create or replace function public.vitta_guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- SQL Editor/service_role (sem usuário logado) e admin podem tudo.
  if auth.uid() is null or public.vitta_is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.role <> 'pendente' then
    raise exception 'Perfil novo nasce pendente; o admin promove o acesso.';
  end if;
  if tg_op = 'UPDATE' and (new.role <> old.role
     or new.professional_id is distinct from old.professional_id) then
    raise exception 'Só o admin altera papel/vínculo do perfil.';
  end if;
  return new;
end;
$$;

drop trigger if exists vitta_guard_profile_role on public.vitta_profiles;
create trigger vitta_guard_profile_role
  before insert or update on public.vitta_profiles
  for each row execute function public.vitta_guard_profile_role();

-- ---------------------------------------------------------------------
-- 3) RLS + políticas
--    Público (anon): lê tratamentos/profissionais/configurações ativos e
--    insere agendamento/lista de espera controlados. NÃO lê paciente,
--    consulta de ninguém, financeiro nem plano.
--    Equipe logada (recepcao/dentista/admin): opera a clínica.
--    Escrita de tratamentos/profissionais/configurações: só admin.
-- ---------------------------------------------------------------------
alter table public.vitta_chairs enable row level security;
alter table public.vitta_professionals enable row level security;
alter table public.vitta_treatments enable row level security;
alter table public.vitta_insurance_plans enable row level security;
alter table public.vitta_patients enable row level security;
alter table public.vitta_appointments enable row level security;
alter table public.vitta_waitlist enable row level security;
alter table public.vitta_treatment_plans enable row level security;
alter table public.vitta_receivables enable row level security;
alter table public.vitta_recalls enable row level security;
alter table public.vitta_blocks enable row level security;
alter table public.vitta_settings enable row level security;
alter table public.vitta_profiles enable row level security;

-- Recria só as políticas vitta_* deste script (idempotente).
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and policyname like 'vitta %'
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Leitura pública do site institucional
create policy "vitta leitura publica tratamentos" on public.vitta_treatments
  for select using (active = true or public.vitta_is_staff());
create policy "vitta leitura publica profissionais" on public.vitta_professionals
  for select using (active = true or public.vitta_is_staff());
create policy "vitta leitura publica configuracoes" on public.vitta_settings
  for select using (true);

-- Admin escreve o catálogo/configurações
create policy "vitta admin escreve tratamentos" on public.vitta_treatments
  for all using (public.vitta_is_admin()) with check (public.vitta_is_admin());
create policy "vitta admin escreve profissionais" on public.vitta_professionals
  for all using (public.vitta_is_admin()) with check (public.vitta_is_admin());
create policy "vitta admin escreve configuracoes" on public.vitta_settings
  for all using (public.vitta_is_admin()) with check (public.vitta_is_admin());

-- Equipe opera consultórios, convênios, pacientes, planos, financeiro,
-- recalls e bloqueios (dado clínico/financeiro nunca é público)
create policy "vitta equipe consultorios" on public.vitta_chairs
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe convenios" on public.vitta_insurance_plans
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe pacientes" on public.vitta_patients
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe planos" on public.vitta_treatment_plans
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe recebiveis" on public.vitta_receivables
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe recalls" on public.vitta_recalls
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta equipe bloqueios" on public.vitta_blocks
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());

-- Consultas: equipe tudo; visitante só INSERE agendamento online válido
-- (sem paciente vinculado, status inicial, data futura, telefone plausível).
create policy "vitta equipe consultas" on public.vitta_appointments
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta agendamento publico" on public.vitta_appointments
  for insert with check (
    source = 'online'
    and status = 'agendada'
    and patient_id is null
    and date >= current_date
    and length(regexp_replace(phone, '\D', '', 'g')) >= 10
    and length(trim(patient_name)) >= 3
    and code like 'VT-%'
  );

-- Lista de espera: visitante insere, equipe opera.
create policy "vitta equipe lista espera" on public.vitta_waitlist
  for all using (public.vitta_is_staff()) with check (public.vitta_is_staff());
create policy "vitta lista espera publica" on public.vitta_waitlist
  for insert with check (
    status = 'aguardando'
    and length(regexp_replace(phone, '\D', '', 'g')) >= 10
    and length(trim(name)) >= 3
  );

-- Perfis: cada um vê/edita o próprio (sem mudar papel, ver trava);
-- admin vê e promove todos.
create policy "vitta perfil proprio" on public.vitta_profiles
  for all
  using (id = auth.uid() or public.vitta_is_admin())
  with check (id = auth.uid() or public.vitta_is_admin());

-- ---------------------------------------------------------------------
-- 4) RPC: paciente consulta/cancela SÓ a própria consulta (código +
--    telefone), sem abrir leitura da tabela para anon.
-- ---------------------------------------------------------------------
create or replace function public.vitta_get_appointment(p_code text, p_phone text)
returns table (
  code text, patient_name text, treatment_id text, professional_id text,
  chair_id text, date date, start_min int, duration_min int,
  status text, first_visit boolean
)
language sql stable security definer set search_path = public as $$
  select a.code, a.patient_name, a.treatment_id, a.professional_id,
         a.chair_id, a.date, a.start_min, a.duration_min,
         a.status, a.first_visit
  from public.vitta_appointments a
  where upper(a.code) = upper(trim(p_code))
    and regexp_replace(a.phone, '\D', '', 'g')
        = regexp_replace(p_phone, '\D', '', 'g');
$$;

create or replace function public.vitta_cancel_appointment(p_code text, p_phone text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  update public.vitta_appointments
     set status = 'cancelada', updated_at = now()
   where upper(code) = upper(trim(p_code))
     and regexp_replace(phone, '\D', '', 'g')
         = regexp_replace(p_phone, '\D', '', 'g')
     and status in ('agendada','confirmada')
     and date >= current_date;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

-- ---------------------------------------------------------------------
-- 5) Permissões da API (o RLS continua decidindo as linhas)
-- ---------------------------------------------------------------------
grant select on public.vitta_treatments, public.vitta_professionals,
  public.vitta_settings to anon, authenticated;
grant insert on public.vitta_appointments, public.vitta_waitlist
  to anon, authenticated;
grant select, insert, update, delete on
  public.vitta_chairs, public.vitta_professionals, public.vitta_treatments,
  public.vitta_insurance_plans, public.vitta_patients,
  public.vitta_appointments, public.vitta_waitlist,
  public.vitta_treatment_plans, public.vitta_receivables,
  public.vitta_recalls, public.vitta_blocks, public.vitta_settings,
  public.vitta_profiles
  to authenticated;
revoke all on public.vitta_patients, public.vitta_treatment_plans,
  public.vitta_receivables, public.vitta_recalls, public.vitta_profiles,
  public.vitta_chairs, public.vitta_insurance_plans, public.vitta_blocks
  from anon;
grant execute on function public.vitta_get_appointment(text, text),
  public.vitta_cancel_appointment(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) Realtime nas consultas (agenda da recepção atualiza na hora)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'vitta_appointments'
     ) then
    alter publication supabase_realtime add table public.vitta_appointments;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 7) Seed DEMONSTRATIVO (fictício, igual ao site). ON CONFLICT DO
--    NOTHING: rodar de novo não sobrescreve edição feita no banco.
-- ---------------------------------------------------------------------
insert into public.vitta_chairs (id, name, sort_order) values
  ('cadeira1', 'Consultório 1', 1),
  ('cadeira2', 'Consultório 2', 2)
on conflict (id) do nothing;

insert into public.vitta_professionals
  (id, name, specialty, chair_id, work_days, start_time, end_time,
   lunch_start, lunch_end, color, sort_order) values
  ('prof1', 'Dra. Marina Vitta (fictícia)', 'Implantodontia e prótese', 'cadeira1', '{1,2,3,4,5}', '08:00', '18:00', '12:00', '13:30', '#217a6d', 1),
  ('prof2', 'Dr. Rafael Costa (fictício)', 'Ortodontia', 'cadeira2', '{1,3,5,6}', '08:00', '18:00', '12:00', '13:30', '#b45309', 2),
  ('prof3', 'Dra. Júlia Prado (fictícia)', 'Clínica geral e odontopediatria', 'cadeira1', '{2,4,6}', '08:00', '17:00', '12:00', '13:00', '#6d28d9', 3)
on conflict (id) do nothing;

insert into public.vitta_treatments
  (id, name, category, benefit, description, duration_min, price_from,
   online_booking, professional_ids, pre_care, post_care, recall_months, sort_order) values
  ('trat-avaliacao', 'Avaliação e plano de tratamento', 'Primeira consulta',
   'Entenda exatamente o que seu sorriso precisa, com orçamento claro antes de começar.',
   'Exame clínico, conversa sobre suas queixas e plano de tratamento explicado passo a passo.',
   45, 0, true, '{prof1,prof2,prof3}',
   'Chegue 10 minutos antes e traga exames ou radiografias recentes, se tiver.',
   'Você sai com o plano e o orçamento por escrito, sem compromisso de fechar na hora.', 6, 1),
  ('trat-implante', 'Implante dentário', 'Implantodontia',
   'Volte a mastigar e sorrir com segurança, com planejamento por etapas.',
   'Avaliação, planejamento, cirurgia do implante e prótese sobre implante em etapas programadas.',
   90, 2900, true, '{prof1}',
   'Informe medicamentos de uso contínuo e siga as orientações enviadas antes da cirurgia.',
   'Repouso, alimentação pastosa nos primeiros dias e retorno programado para revisão.', 6, 2),
  ('trat-ortodontia', 'Ortodontia (aparelho)', 'Ortodontia',
   'Alinhe os dentes com acompanhamento mensal e previsão de prazo desde o início.',
   'Avaliação ortodôntica, documentação, instalação e manutenções mensais programadas.',
   60, 180, true, '{prof2}',
   'Escove bem os dentes antes da consulta de instalação e manutenção.',
   'Evite alimentos muito duros e use a cera ortodôntica se algum fio incomodar.', 1, 3),
  ('trat-clareamento', 'Clareamento dental', 'Estética',
   'Sorriso mais claro com protocolo supervisionado, sem agredir o esmalte.',
   'Clareamento de consultório ou supervisionado em casa, conforme avaliação.',
   60, 890, true, '{prof1,prof3}',
   'Uma limpeza prévia pode ser indicada para o melhor resultado.',
   'Evite alimentos com corante forte nas primeiras 48 horas.', 12, 4),
  ('trat-protese', 'Prótese dentária', 'Prótese',
   'Recupere função e estética com prótese planejada para o seu caso.',
   'Coroas, pontes e próteses removíveis com provas e ajustes programados.',
   60, 1200, true, '{prof1}',
   'Traga sua prótese atual, se usar, para avaliarmos juntos.',
   'Período de adaptação com retornos de ajuste inclusos no plano.', 6, 5),
  ('trat-clinica', 'Clínica geral e restauração', 'Clínica geral',
   'Trate cáries e restaurações com calma, explicando cada etapa antes de fazer.',
   'Restaurações, tratamento de cárie e cuidados preventivos do dia a dia.',
   45, 220, true, '{prof1,prof3}',
   'Avise se tiver sensibilidade ou medo de anestesia — adaptamos o ritmo.',
   'Evite mastigar do lado anestesiado até passar o efeito.', 6, 6),
  ('trat-limpeza', 'Limpeza e prevenção', 'Prevenção',
   'Remova tártaro e placa e mantenha a gengiva saudável com retorno programado.',
   'Profilaxia completa, remoção de tártaro e orientações de higiene personalizadas.',
   45, 180, true, '{prof1,prof2,prof3}',
   'Não é preciso preparo especial.',
   'Retorno preventivo sugerido a cada 6 meses — a gente te lembra.', 6, 7),
  ('trat-infantil', 'Odontopediatria', 'Infantil',
   'Atendimento lúdico e sem pressa para a criança perder o medo de dentista.',
   'Primeira visita, prevenção e tratamentos infantis com linguagem adequada à idade.',
   40, 160, true, '{prof3}',
   'Conte para a criança que ela vai conhecer a cadeira que sobe e desce.',
   'Orientações de escovação para os responsáveis ao final da consulta.', 6, 8)
on conflict (id) do nothing;

insert into public.vitta_insurance_plans (id, name, notes, covered_treatment_ids) values
  ('conv1', 'OdontoVida (convênio fictício)',
   'Cobertura demo para avaliação, limpeza e clínica geral.',
   '{trat-avaliacao,trat-limpeza,trat-clinica}'),
  ('conv2', 'SorrisoPlan (convênio fictício)',
   'Cobertura demo parcial; confirmar elegibilidade na recepção.',
   '{trat-avaliacao,trat-limpeza,trat-infantil}')
on conflict (id) do nothing;

-- Configurações demonstrativas (só preenche se ainda estiver vazia).
update public.vitta_settings
   set data = '{
     "clinicName": "Vitta Odontologia",
     "whatsapp": "5544999999999",
     "address": "Rua das Palmeiras, 123 — Centro (endereço fictício)",
     "city": "Douradina/PR",
     "minAdvanceHours": 2,
     "bookingWindowDays": 30,
     "cancelAdvanceHours": 4,
     "onlineBookingEnabled": true,
     "reminderTemplate": "Olá, {paciente}! Aqui é da Vitta Odontologia. Lembrando da sua consulta de {tratamento} no dia {data} às {hora}. Pode confirmar sua presença respondendo esta mensagem?",
     "hours": {
       "0": {"enabled": false, "open": "08:00", "close": "12:00", "lunchStart": "12:00", "lunchEnd": "12:00"},
       "1": {"enabled": true, "open": "08:00", "close": "18:00", "lunchStart": "12:00", "lunchEnd": "13:30"},
       "2": {"enabled": true, "open": "08:00", "close": "18:00", "lunchStart": "12:00", "lunchEnd": "13:30"},
       "3": {"enabled": true, "open": "08:00", "close": "18:00", "lunchStart": "12:00", "lunchEnd": "13:30"},
       "4": {"enabled": true, "open": "08:00", "close": "18:00", "lunchStart": "12:00", "lunchEnd": "13:30"},
       "5": {"enabled": true, "open": "08:00", "close": "18:00", "lunchStart": "12:00", "lunchEnd": "13:30"},
       "6": {"enabled": true, "open": "08:00", "close": "12:00", "lunchStart": "12:00", "lunchEnd": "12:00"}
     }
   }'::jsonb,
       updated_at = now()
 where id = 1 and (data is null or data = '{}'::jsonb);

-- ---------------------------------------------------------------------
-- 8) DEPOIS de logar uma vez (Supabase Auth), promova sua conta a admin
--    rodando UMA vez, trocando pelo seu e-mail:
--
--    update public.vitta_profiles set role = 'admin'
--    where email = 'seu-email@exemplo.com';
-- ---------------------------------------------------------------------
