-- =====================================================================
--  Conventions de stage · base de données (Supabase, offre gratuite)
--  À coller UNE FOIS dans Supabase › SQL Editor › New query › Run.
--  Avant de lancer : remplacez l'adresse ci-dessous (ligne « ADMIN »)
--  par l'adresse e-mail de la personne qui administrera l'application.
--  Le script peut être relancé sans risque : il ne supprime aucune donnée.
-- =====================================================================

-- ---------- tables ----------
create table if not exists public.docs (
  col        text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  eleve      text generated always as (
               case when col in ('eleves','profils') then id else data->>'eleve' end
             ) stored,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (col, id)
);
create index if not exists docs_eleve on public.docs (eleve);

create table if not exists public.membres (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('admin','vs','prof','eleve')),
  nom        text not null default '',
  email      text not null default '',
  eleve      text,
  classes    text[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index if not exists membres_eleve on public.membres (eleve) where eleve is not null;
alter table public.membres add column if not exists prof text;
create unique index if not exists membres_prof on public.membres (prof) where prof is not null;

-- essais de connexion ratés (élèves, professeurs, vie scolaire) : 8 essais puis 15 minutes de blocage
create table if not exists public.essais_connexion (
  cle     text primary key,
  essais  int not null default 0,
  bloque  timestamptz
);

create table if not exists public.invitations (
  email      text primary key,
  role       text not null check (role in ('admin','vs','prof')),
  nom        text not null default '',
  classes    text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- rôle « compta » : le service comptabilité ne voit que les fiches de frais qui lui sont transmises
alter table public.membres drop constraint if exists membres_role_check;
alter table public.membres add constraint membres_role_check check (role in ('admin','vs','prof','eleve','compta'));
alter table public.invitations drop constraint if exists invitations_role_check;
alter table public.invitations add constraint invitations_role_check check (role in ('admin','vs','prof','compta'));

create table if not exists public.codes_eleves (
  eleve      text primary key,
  code_hash  text not null,
  essais     int  not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- qui suis-je ? ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.membres where user_id = auth.uid() $$;

create or replace function public.my_eleve() returns text
language sql stable security definer set search_path = public as
$$ select eleve from public.membres where user_id = auth.uid() and role = 'eleve' $$;

create or replace function public.my_prof() returns text
language sql stable security definer set search_path = public as
$$ select prof from public.membres where user_id = auth.uid() and role = 'prof' $$;

-- identifiant Pronote normalisé : minuscules, sans espaces
create or replace function public.norm_ident(t text) returns text
language sql immutable as
$$ select lower(regexp_replace(coalesce(t,''), '\s', '', 'g')) $$;

-- élève titulaire d'une convention (lu sans passer par les règles d'accès)
-- le professeur connecté est-il professeur principal de cette classe ?
create or replace function public.pp_de(cl text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.docs where col = 'classes' and id = cl and data->>'profId' = public.my_prof()) $$;

create or replace function public.convention_de(cid text) returns text
language sql stable security definer set search_path = public as
$$ select data->>'eleve' from public.docs where col = 'conventions' and id = cid $$;

-- ---------- règles d'accès aux données ----------
alter table public.docs enable row level security;
alter table public.membres enable row level security;
alter table public.invitations enable row level security;
alter table public.codes_eleves enable row level security;
alter table public.essais_connexion enable row level security;

drop policy if exists docs_lire on public.docs;
create policy docs_lire on public.docs for select to authenticated using (
  public.my_role() = 'admin'
  or (public.my_role() in ('vs','prof') and col not in ('ribs','scans','pieces','profs','frais'))
  or (public.my_role() = 'prof' and col = 'profs' and id = public.my_prof())
  -- fiches de frais : chaque professeur ne voit que les siennes
  or (public.my_role() = 'prof' and col = 'frais' and data->>'prof' = public.my_prof())
  -- comptabilité : réglages et noms, et seulement les fiches transmises par le DDFPT
  or (public.my_role() = 'compta' and (col in ('config','classes','periodes')
      or (col = 'frais' and data->>'statut' in ('transmise','acquittee','versee'))))
  or (public.my_role() = 'eleve' and (
        col in ('config','classes','periodes','entreprises')
        or (eleve = public.my_eleve() and col not in ('ribs','scans','pieces','notes','incidents'))
     ))
);

drop policy if exists docs_ajouter on public.docs;
create policy docs_ajouter on public.docs for insert to authenticated with check (
  public.my_role() = 'admin'
  or (public.my_role() in ('vs','prof') and col in ('esign','signatures','presences','demarches','profils','missions','visitecr'))
  or (public.my_role() = 'prof' and col = 'frais' and data->>'prof' = public.my_prof() and id like 'fr\_' || public.my_prof() || '\_%')
  -- comptabilité : enregistrement (upsert) d'une fiche existante seulement, contrôlé par docs_garde
  or (public.my_role() = 'compta' and col = 'frais')
  -- équipe pédagogique : le professeur principal de la classe
  or (public.my_role() = 'prof' and col = 'equipes' and public.pp_de(id))
  or (public.my_role() = 'eleve' and col in ('demarches','profils','signatures') and eleve = public.my_eleve())
  -- l'élève fait signer sa propre convention (lui, ses parents, l'entreprise) depuis son espace
  or (public.my_role() = 'eleve' and col = 'esign' and eleve = public.my_eleve()
      and data->>'k' in ('eleve','resp','ent') and id = (data->>'conv') || '_' || (data->>'k')
      and public.convention_de(data->>'conv') = public.my_eleve())
);

drop policy if exists docs_modifier on public.docs;
create policy docs_modifier on public.docs for update to authenticated using (
  public.my_role() = 'admin'
  or (public.my_role() = 'prof' and col = 'frais' and data->>'prof' = public.my_prof())
  or (public.my_role() = 'compta' and col = 'frais' and data->>'statut' in ('transmise','acquittee','versee'))
  or (public.my_role() = 'prof' and col = 'equipes' and public.pp_de(id))
  or (public.my_role() in ('vs','prof') and col in ('esign','signatures','presences','demarches','profils','missions','visitecr'))
  or (public.my_role() = 'eleve' and col in ('demarches','profils','signatures') and eleve = public.my_eleve())
) with check (
  public.my_role() = 'admin'
  or (public.my_role() = 'prof' and col = 'frais' and data->>'prof' = public.my_prof() and id like 'fr\_' || public.my_prof() || '\_%')
  or (public.my_role() = 'compta' and col = 'frais')
  or (public.my_role() = 'prof' and col = 'equipes' and public.pp_de(id))
  or (public.my_role() in ('vs','prof') and col in ('esign','signatures','presences','demarches','profils','missions','visitecr'))
  or (public.my_role() = 'eleve' and col in ('demarches','profils','signatures') and eleve = public.my_eleve())
);

drop policy if exists docs_supprimer on public.docs;
create policy docs_supprimer on public.docs for delete to authenticated using (
  public.my_role() = 'admin'
  or (public.my_role() in ('vs','prof') and col in ('presences','demarches','missions'))
  or (public.my_role() = 'eleve' and col = 'demarches' and eleve = public.my_eleve()
      and coalesce((data->>'valide')::boolean, false) = false)
);

-- un élève ne peut ni valider ses propres démarches ni modifier ses contrôles
create or replace function public.docs_garde() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := public.my_role();
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  -- un professeur transmet sa fiche de frais, mais ne peut ni la signer pour le DDFPT ni la marquer transmise à la comptabilité
  if r = 'prof' and new.col = 'frais' then
    if tg_op = 'UPDATE' and old.data->>'statut' in ('signee','transmise','acquittee','versee') then
      raise exception 'Fiche de frais déjà signée par le DDFPT';
    end if;
    -- le taux kilométrique vient toujours des réglages de l'administration
    new.data := (new.data - 'dd' - 'compta' - 'corr' - 'vu' - 'acq' - 'verse' - 'montant')
                || jsonb_build_object('statut', 'envoyee', 'prof', public.my_prof(),
                     'taux', coalesce((select c.data->>'fraisKm' from public.docs c where c.col = 'config' and c.id = 'etab'), ''));
  end if;
  -- la comptabilité n'indique que l'acquittement et le versement d'une fiche déjà transmise
  if r = 'compta' then
    if new.col <> 'frais' then raise exception 'réservé aux fiches de frais'; end if;
    if tg_op = 'INSERT' then
      if not exists (select 1 from public.docs d where d.col = 'frais' and d.id = new.id
                     and d.data->>'statut' in ('transmise','acquittee','versee')) then
        raise exception 'fiche de frais non transmise à la comptabilité';
      end if;
    else
      if old.data->>'statut' not in ('transmise','acquittee','versee') or new.data->>'statut' not in ('transmise','acquittee','versee') then
        raise exception 'fiche de frais non transmise à la comptabilité';
      end if;
      new.data := (old.data - 'acq' - 'verse' - 'statut')
                  || jsonb_strip_nulls(jsonb_build_object('acq', new.data->'acq', 'verse', new.data->'verse', 'statut', new.data->'statut'));
    end if;
  end if;
  if r = 'eleve' then
    if new.col = 'demarches' then
      new.data := new.data - 'valide' - 'validePar' - 'valideLe' - 'preuveVue';
      if tg_op = 'UPDATE' then
        new.data := new.data || jsonb_strip_nulls(jsonb_build_object(
          'valide', old.data->'valide', 'validePar', old.data->'validePar',
          'valideLe', old.data->'valideLe', 'preuveVue', old.data->'preuveVue'));
      end if;
    elsif new.col = 'esign' then
      new.data := new.data || jsonb_build_object('mode', 'eleve');
    elsif new.col = 'profils' then
      new.data := (case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end)
                  || jsonb_strip_nulls(jsonb_build_object('metier', new.data->'metier', 'zone', new.data->'zone', 'prop', new.data->'prop', 'adresse', new.data->'adresse', 'arrivee', new.data->'arrivee', 'engage', new.data->'engage'));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists docs_garde on public.docs;
create trigger docs_garde before insert or update on public.docs
  for each row execute function public.docs_garde();

drop policy if exists membres_lire on public.membres;
create policy membres_lire on public.membres for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');
drop policy if exists membres_gerer on public.membres;
create policy membres_gerer on public.membres for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

drop policy if exists invitations_gerer on public.invitations;
create policy invitations_gerer on public.invitations for all to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

drop policy if exists codes_gerer on public.codes_eleves;
create policy codes_gerer on public.codes_eleves for all to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- annuaire des professeurs (sans dates de naissance) pour les professeurs et la vie scolaire
create or replace function public.annuaire_profs() returns table(id text, data jsonb)
language sql stable security definer set search_path = public as $$
  select d.id, jsonb_strip_nulls(jsonb_build_object('nom', d.data->'nom', 'prenom', d.data->'prenom', 'email', d.data->'email', 'tel', d.data->'tel', 'login', d.data->'login'))
  from public.docs d where d.col = 'profs' and public.my_role() in ('admin','vs','prof')
$$;
revoke all on function public.annuaire_profs() from public;
grant execute on function public.annuaire_profs() to authenticated;

-- ---------- création des comptes ----------
-- Adulte : après inscription, rejoint l'application si une invitation existe à son adresse.
create or replace function public.rejoindre() returns text
language plpgsql security definer set search_path = public as $$
declare inv public.invitations; r text; em text := lower(coalesce(auth.email(), ''));
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select role into r from public.membres where user_id = auth.uid();
  if r is not null then return r; end if;
  select * into inv from public.invitations where lower(email) = em;
  if not found then return null; end if;
  insert into public.membres (user_id, role, nom, email, classes)
    values (auth.uid(), inv.role, inv.nom, em, inv.classes);
  delete from public.invitations where lower(email) = em;
  return inv.role;
end $$;

-- Élèves, professeurs, vie scolaire : identifiant nom.initiale + date de naissance (JJMMAAAA).
drop function if exists public.verifier_code(text, text);
drop function if exists public.rejoindre_eleve(text, text);
drop function if exists public.reinit_eleve(text);

create or replace function public.mdp_naiss(n text) returns text
language sql immutable as
$$ select case when coalesce(n,'') ~ '^\d{4}-\d{2}-\d{2}' then substr(n,9,2) || substr(n,6,2) || substr(n,1,4) end $$;

-- fiche correspondant à l'identifiant et au mot de passe (null si incorrect) ; 'vs' pour la vie scolaire
create or replace function public.compte_cible(p_type text, p_login text, p_mdp text) returns text
language plpgsql stable security definer set search_path = public as $$
declare l text := lower(trim(coalesce(p_login,''))); m text := regexp_replace(coalesce(p_mdp,''), '\D', '', 'g'); r text;
begin
  if p_type = 'vs' then
    return case when l = 'viescolaire' and lower(trim(coalesce(p_mdp,''))) = 'viescolaire' then 'vs' end;
  end if;
  if p_type not in ('eleve','prof') or l = '' or length(m) <> 8 then return null; end if;
  select id into r from public.docs
    where col = case p_type when 'eleve' then 'eleves' else 'profs' end
      and lower(data->>'login') = l and public.mdp_naiss(data->>'naissance') = m
    limit 1;
  return r;
end $$;

-- avant inscription (sans compte) : 'nouveau', 'existe', 'bloque' ou null si incorrect
create or replace function public.activer_compte(p_type text, p_login text, p_mdp text) returns text
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(p_type,'') || ':' || lower(trim(coalesce(p_login,''))); e public.essais_connexion; t text;
begin
  select * into e from public.essais_connexion where cle = k;
  if found and e.bloque is not null and e.bloque > now() then return 'bloque'; end if;
  t := public.compte_cible(p_type, p_login, p_mdp);
  if t is null then
    insert into public.essais_connexion as x (cle, essais) values (k, 1)
      on conflict (cle) do update set essais = case when x.bloque is not null then 1 else x.essais + 1 end,
                                      bloque = case when x.bloque is null and x.essais + 1 >= 8 then now() + interval '15 minutes' end;
    return null;
  end if;
  delete from public.essais_connexion where cle = k;
  if exists (select 1 from public.membres where
       (p_type = 'eleve' and role = 'eleve' and eleve = t) or (p_type = 'prof' and role = 'prof' and prof = t)
       or (p_type = 'vs' and role = 'vs' and email like 'viescolaire@%')) then return 'existe'; end if;
  return 'nouveau';
end $$;

-- après inscription : relie le compte à sa fiche
create or replace function public.rejoindre_compte(p_type text, p_login text, p_mdp text) returns text
language plpgsql security definer set search_path = public as $$
declare t text; n text; em text := lower(coalesce(auth.email(),'')); l text := lower(trim(coalesce(p_login,''))); r text; cl text[];
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select role into r from public.membres where user_id = auth.uid();
  if r is not null then return r; end if;
  t := public.compte_cible(p_type, p_login, p_mdp);
  if t is null then raise exception 'identifiant ou mot de passe incorrect'; end if;
  if split_part(em, '@', 1) <> (case p_type when 'vs' then 'viescolaire' when 'prof' then 'prof.' || l else l end) then
    raise exception 'adresse du compte incorrecte';
  end if;
  if p_type = 'vs' then
    insert into public.membres (user_id, role, nom, email) values (auth.uid(), 'vs', 'Vie scolaire', em);
  elsif p_type = 'prof' then
    select trim(coalesce(data->>'prenom','') || ' ' || coalesce(data->>'nom','')) into n from public.docs where col = 'profs' and id = t;
    select coalesce(array_agg(id), '{}') into cl from public.docs where col = 'classes' and data->>'profId' = t;
    insert into public.membres (user_id, role, nom, email, prof, classes) values (auth.uid(), 'prof', coalesce(n,''), em, t, cl);
  else
    select trim(coalesce(data->>'prenom','') || ' ' || coalesce(data->>'nom','')) into n from public.docs where col = 'eleves' and id = t;
    insert into public.membres (user_id, role, nom, email, eleve) values (auth.uid(), 'eleve', coalesce(n,''), em, t);
  end if;
  return p_type;
end $$;

-- Administration : réinitialiser le compte d'un élève ou d'un professeur (date de naissance corrigée…)
create or replace function public.reinit_compte(p_type text, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
declare l text;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'réservé à l''administration'; end if;
  select lower(data->>'login') into l from public.docs where col = case p_type when 'prof' then 'profs' else 'eleves' end and id = p_ref;
  delete from auth.users where id in (select user_id from public.membres where
    (p_type = 'eleve' and role = 'eleve' and eleve = p_ref) or (p_type = 'prof' and role = 'prof' and prof = p_ref));
  if coalesce(l,'') <> '' then
    delete from auth.users u where split_part(lower(u.email), '@', 1) = case p_type when 'prof' then 'prof.' || l else l end
      and not exists (select 1 from public.membres m where m.user_id = u.id and m.role = 'admin');
  end if;
  delete from public.essais_connexion where cle = p_type || ':' || coalesce(l,'');
end $$;

create or replace function public.retirer_membre(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'réservé à l''administration'; end if;
  if p_user = auth.uid() then raise exception 'vous ne pouvez pas retirer votre propre compte'; end if;
  delete from auth.users where id = p_user;
end $$;

revoke all on function public.compte_cible(text, text, text) from public;
revoke all on function public.activer_compte(text, text, text) from public;
revoke all on function public.rejoindre_compte(text, text, text) from public;
revoke all on function public.rejoindre() from public;
revoke all on function public.reinit_compte(text, text) from public;
revoke all on function public.retirer_membre(uuid) from public;
grant execute on function public.activer_compte(text, text, text) to anon, authenticated;
grant execute on function public.rejoindre_compte(text, text, text) to authenticated;
grant execute on function public.rejoindre() to authenticated;
grant execute on function public.reinit_compte(text, text) to authenticated;
grant execute on function public.retirer_membre(uuid) to authenticated;

grant select, insert, update, delete on public.docs, public.invitations, public.codes_eleves to authenticated;
grant select, update on public.membres to authenticated;
revoke all on public.docs, public.membres, public.invitations, public.codes_eleves, public.essais_connexion from anon;
revoke all on public.essais_connexion from authenticated;

-- ---------- lien sécurisé pour l'entreprise : compléter et signer sans compte ----------
create table if not exists public.liens_entreprise (
  cid       text primary key,
  tok_hash  text not null,
  eleve     text not null,
  cree      timestamptz not null default now(),
  expire    timestamptz not null default now() + interval '60 days'
);
alter table public.liens_entreprise enable row level security;
revoke all on public.liens_entreprise from anon, authenticated;

-- l'élève (pour sa convention), un professeur ou l'administration crée le lien
create or replace function public.ent_lien(p_cid text) returns text
language plpgsql security definer set search_path = public as $$
declare e text := public.convention_de(p_cid); r text := public.my_role(); t text;
begin
  if e is null then raise exception 'convention introuvable'; end if;
  if not (r in ('admin','prof') or (r = 'eleve' and e = public.my_eleve())) then raise exception 'accès refusé'; end if;
  t := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.liens_entreprise (cid, tok_hash, eleve) values (p_cid, encode(sha256(convert_to(t, 'UTF8')), 'hex'), e)
    on conflict (cid) do update set tok_hash = excluded.tok_hash, eleve = excluded.eleve, cree = now(), expire = now() + interval '60 days';
  return t;
end $$;

create or replace function public.ent_ok(p_cid text, p_tok text) returns text
language sql stable security definer set search_path = public as $$
  select eleve from public.liens_entreprise
  where cid = p_cid and tok_hash = encode(sha256(convert_to(coalesce(p_tok, ''), 'UTF8')), 'hex') and expire > now()
$$;

-- ce que l'entreprise voit : uniquement sa convention
create or replace function public.ent_dossier(p_cid text, p_tok text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e text := public.ent_ok(p_cid, p_tok); conv jsonb; el jsonb; pf jsonb; res jsonb;
begin
  if e is null then return '[]'::jsonb; end if;
  select data into conv from public.docs where col = 'conventions' and id = p_cid;
  select data into el from public.docs where col = 'eleves' and id = e;
  select data into pf from public.docs where col = 'profils' and id = e;
  select coalesce(jsonb_agg(jsonb_build_object('col', d.col, 'id', d.id, 'data', case when d.col = 'config' then d.data - 'codes' else d.data end)), '[]'::jsonb) into res
  from public.docs d
  where (d.col = 'config' and d.id = 'etab')
     or (d.col = 'conventions' and d.id = p_cid)
     or (d.col = 'eleves' and d.id = e)
     or (d.col = 'classes' and d.id = el->>'classe')
     or (d.col = 'periodes' and d.id = conv->>'periode')
     or (d.col = 'entreprises' and d.id = conv->>'entreprise')
     or (d.col = 'esign' and d.data->>'conv' = p_cid);
  if pf->'prop'->p_cid is not null then
    res := res || jsonb_build_array(jsonb_build_object('col', 'profils', 'id', e, 'data', jsonb_build_object('prop', jsonb_build_object(p_cid, pf->'prop'->p_cid))));
  end if;
  return res;
end $$;

-- ce que l'entreprise peut écrire : sa fiche (tant que le lycée ne l'a pas enregistrée) et sa signature
create or replace function public.ent_ecrire(p_cid text, p_tok text, p_col text, p_id text, p_data jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare e text := public.ent_ok(p_cid, p_tok); conv jsonb; pf jsonb; avant jsonb; apres jsonb; k text; chg boolean := false;
begin
  if e is null then raise exception 'lien invalide ou expiré'; end if;
  select data into conv from public.docs where col = 'conventions' and id = p_cid;
  if p_col = 'esign' then
    if p_id <> p_cid || '_ent' or p_data->>'k' <> 'ent' or p_data->>'conv' <> p_cid then raise exception 'écriture refusée'; end if;
    if exists (select 1 from public.docs where col = 'esign' and id = p_id) then raise exception 'déjà signée'; end if;
    insert into public.docs (col, id, data) values ('esign', p_id, p_data || jsonb_build_object('mode', 'lien', 'eleve', e, 'par', ''));
    return 'ok';
  elsif p_col = 'profils' then
    if p_id <> e or coalesce(conv->>'entreprise', '') <> '' then raise exception 'écriture refusée'; end if;
    apres := p_data->'prop'->p_cid;
    if coalesce(jsonb_typeof(apres), '') <> 'object' then raise exception 'fiche manquante'; end if;
    select data into pf from public.docs where col = 'profils' and id = e;
    avant := coalesce(pf->'prop'->p_cid, '{}'::jsonb);
    foreach k in array array['raison','siret','secteur','adresse','cp','ville','tel','email','rep','repFn','tuteur','tuteurFn','tuteurTel','tuteurMail','horaires','activites'] loop
      if coalesce(avant->>k, '') <> coalesce(apres->>k, '') then chg := true; end if;
    end loop;
    insert into public.docs (col, id, data) values ('profils', e, jsonb_build_object('prop', jsonb_build_object(p_cid, apres)))
      on conflict (col, id) do update set data = coalesce(public.docs.data, '{}'::jsonb)
        || jsonb_build_object('prop', coalesce(public.docs.data->'prop', '{}'::jsonb) || jsonb_build_object(p_cid, apres));
    if chg then
      delete from public.docs where col = 'esign' and data->>'conv' = p_cid and data->>'k' in ('eleve', 'resp');
      if found then return 'reset'; end if;
    end if;
    return 'ok';
  end if;
  raise exception 'écriture refusée';
end $$;

revoke all on function public.ent_lien(text) from public;
revoke all on function public.ent_ok(text, text) from public;
revoke all on function public.ent_dossier(text, text) from public;
revoke all on function public.ent_ecrire(text, text, text, text, jsonb) from public;
grant execute on function public.ent_lien(text) to authenticated;
grant execute on function public.ent_dossier(text, text) to anon, authenticated;
grant execute on function public.ent_ecrire(text, text, text, text, jsonb) to anon, authenticated;

-- ---------- temps réel ----------
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- ---------- fichiers (pièces justificatives, scans) : administration seulement ----------
insert into storage.buckets (id, name, public) values ('fichiers', 'fichiers', false)
  on conflict (id) do nothing;
drop policy if exists fichiers_admin on storage.objects;
create policy fichiers_admin on storage.objects for all to authenticated
  using (bucket_id = 'fichiers' and public.my_role() = 'admin')
  with check (bucket_id = 'fichiers' and public.my_role() = 'admin');

-- ---------- ADMIN : remplacez l'adresse ci-dessous ----------
insert into public.invitations (email, role, nom)
  values (lower('ADRESSE.ADMIN@exemple.fr'), 'admin', 'Administration')
  on conflict (email) do nothing;
