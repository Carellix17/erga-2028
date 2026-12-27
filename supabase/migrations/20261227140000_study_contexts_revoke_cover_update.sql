-- La copertina dei corsi non è più scritta dal client (hook useCourseImage rimosso):
-- authenticated può aggiornare solo file_name. cover_image_url resta leggibile.
REVOKE UPDATE (cover_image_url) ON public.study_contexts FROM authenticated;
