create extension if not exists pgcrypto;
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', role text not null default 'viewer' check (role in ('admin','employee','viewer')),
 created_at timestamptz not null default now()
);
create table if not exists public.projects (
 id uuid primary key default gen_random_uuid(), name text not null,
 is_public boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.floorplans (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
 name text not null, image_url text not null default '/floorplan-demo.png', sort_order int not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.pins (
 id uuid primary key default gen_random_uuid(), floorplan_id uuid not null references public.floorplans(id) on delete cascade,
 code text not null, title text not null default '', x double precision not null check(x between 0 and 1),
 y double precision not null check(y between 0 and 1), created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create table if not exists public.photos (
 id uuid primary key default gen_random_uuid(), pin_id uuid not null references public.pins(id) on delete cascade,
 image_url text, file_name text not null default '', uploaded_by uuid references public.profiles(id) on delete set null, uploaded_by_name text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists pins_floorplan_id_idx on public.pins(floorplan_id);
create index if not exists photos_pin_id_created_at_idx on public.photos(pin_id,created_at desc);
create or replace function public.set_photo_uploader_name() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 select full_name into new.uploaded_by_name from public.profiles where id=new.uploaded_by;
 return new;
end; $$;
drop trigger if exists set_photo_uploader_name_before_insert on public.photos;
create trigger set_photo_uploader_name_before_insert before insert on public.photos for each row execute procedure public.set_photo_uploader_name();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,full_name,role) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),'viewer') on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created_site_progress on auth.users;
create trigger on_auth_user_created_site_progress after insert on auth.users for each row execute procedure public.handle_new_user();
create or replace function public.current_app_role() returns text language sql stable security definer set search_path = '' as $$
 select role from public.profiles where id=auth.uid()
$$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.floorplans enable row level security;
alter table public.pins enable row level security;
alter table public.photos enable row level security;
create policy "public read public projects" on public.projects for select using(is_public);
create policy "public read floorplans" on public.floorplans for select using(exists(select 1 from public.projects p where p.id=project_id and p.is_public));
create policy "public read pins" on public.pins for select using(exists(select 1 from public.floorplans f join public.projects p on p.id=f.project_id where f.id=floorplan_id and p.is_public));
create policy "public read photos" on public.photos for select using(exists(select 1 from public.pins i join public.floorplans f on f.id=i.floorplan_id join public.projects p on p.id=f.project_id where i.id=pin_id and p.is_public));
create policy "read own profile or admin" on public.profiles for select to authenticated using(id=auth.uid() or public.current_app_role()='admin');
create policy "staff create pins" on public.pins for insert to authenticated with check(public.current_app_role() in ('admin','employee') and created_by=auth.uid());
create policy "staff update pins" on public.pins for update to authenticated using(public.current_app_role()='admin') with check(public.current_app_role()='admin');
create policy "admin delete pins" on public.pins for delete to authenticated using(public.current_app_role()='admin');
create policy "staff add photos" on public.photos for insert to authenticated with check(public.current_app_role() in ('admin','employee') and uploaded_by=auth.uid());
create policy "admin delete photos" on public.photos for delete to authenticated using(public.current_app_role()='admin');

insert into public.projects(id,name,is_public) values('10000000-0000-4000-8000-000000000001','Dự án mặt bằng',true) on conflict(id) do nothing;
insert into public.floorplans(id,project_id,name,image_url,sort_order) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Mặt bằng 01','/floorplan-demo.png',1),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Mặt bằng 02','/floorplan-demo.png',2)
on conflict(id) do nothing;

grant usage on schema public to anon, authenticated;
grant select on public.projects, public.floorplans, public.pins, public.photos to anon, authenticated;
grant select on public.profiles to authenticated;
grant insert, update, delete on public.pins to authenticated;
grant insert, delete on public.photos to authenticated;
