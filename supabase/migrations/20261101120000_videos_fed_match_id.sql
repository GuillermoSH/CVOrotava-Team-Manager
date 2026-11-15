-- Vídeos de partidos de otros equipos (los de la federación sin partido nuestro enlazado).
-- Un vídeo por partido de la federación.

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS fed_match_id bigint REFERENCES public.fed_matches(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_videos_one_per_fed_match ON public.videos (fed_match_id)
  WHERE fed_match_id IS NOT NULL;
