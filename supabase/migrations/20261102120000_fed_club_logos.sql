-- Escudo de cada club de la federación, copiado a nuestro Storage para no depender
-- del CDN de Leverade. El escudo es del club (estable entre temporadas), no del equipo.

alter table public.fed_clubs
  add column if not exists logo_path text,          -- ruta dentro del bucket `team-logos`
  add column if not exists logo_source_url text,    -- URL de la federación de la que se descargó
  add column if not exists logo_synced_at timestamptz;

-- Bucket público (los escudos no son datos personales): se sirven con caché, sin firmar.
-- Solo escribe el service role del sync.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-logos', 'team-logos', true, 204800, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
