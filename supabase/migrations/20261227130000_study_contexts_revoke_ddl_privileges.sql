-- study_contexts: authenticated non ha bisogno di TRUNCATE, TRIGGER, REFERENCES
-- (restano SELECT, DELETE e UPDATE di file_name/cover_image_url). Idempotente.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.study_contexts FROM PUBLIC, anon, authenticated;
