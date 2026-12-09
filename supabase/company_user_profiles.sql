-- Per-person Coop profile (additive; Staging first). Owner ask 2026-12-10:
-- make Coop personal: a profile photo, a display name, and a theme that follows
-- the person across devices.
--   display_name — overrides the Google name in the menu, Users & Roles and
--                  attribution lines. Null = use the Google name.
--   avatar_path  — object key in the private `avatars` bucket. A fresh random key
--                  per upload, so /api/avatar/<key> can be cached as immutable.
--   theme        — 'light' | 'dark' | 'system'. Null = never chosen (the app's
--                  light-first default, or whatever this browser last used).
-- Teammates in the same company see the photo and name (served through the
-- app, which checks the shared company). Service-role only (RLS on, no policies).

create table if not exists public.company_user_profiles (
  user_email   text primary key,
  display_name text,
  avatar_path  text,
  theme        text,
  updated_at   timestamptz not null default now(),
  constraint company_user_profiles_email_lower check (user_email = lower(user_email)),
  constraint company_user_profiles_name_len check (
    display_name is null or (char_length(display_name) between 1 and 60 and display_name = btrim(display_name))
  ),
  constraint company_user_profiles_avatar_shape check (
    avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}\.(webp|jpg)$'
  ),
  constraint company_user_profiles_theme check (theme is null or theme in ('light', 'dark', 'system'))
);

create unique index if not exists company_user_profiles_avatar_path_key
  on public.company_user_profiles (avatar_path) where avatar_path is not null;

alter table public.company_user_profiles enable row level security;
revoke all on public.company_user_profiles from anon, authenticated;

comment on table public.company_user_profiles is
  'Coop profile per user: display name, avatar object key, theme. Service-role only.';

-- Private bucket for profile photos. The app crops and re-encodes to a 512px WebP
-- in the browser (JPEG on Safari, which can't encode WebP from a canvas); the bucket still caps size and type in case anything else writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;
