-- Pocket Mystery: stan gry liczony w kodzie (odkryte wskazówki, etap, próby oskarżenia, podpowiedzi).
-- Wklej całość w Supabase: SQL Editor -> New query -> Run, PRZED scaleniem kodu, który z tego korzysta.
-- Kolumnę ustawia wyłącznie serwer. Trwające gry mają pusty obiekt i dokończą się po staremu.

alter table public.gry
  add column stan jsonb not null default '{}'::jsonb;
