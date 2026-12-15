-- Official media: https://www.minodevgames.com/rabbit-steel-press-kit
-- Release trailer supplied by the project owner; no media schema changes.
BEGIN;
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.games WHERE id='c1736001-ea4d-4c64-9383-dab2c3c9d114' AND title='Rabbit and Steel')
  THEN RAISE EXCEPTION 'Run the Rabbit and Steel seed first'; END IF;
END;
$guard$;
INSERT INTO public.game_media (id,game_id,media_type,storage_path,external_url,sort_order)
VALUES
('2a4f87be-b9ed-4c68-901d-75071de02201','c1736001-ea4d-4c64-9383-dab2c3c9d114','screenshot','catalog/rabbit-and-steel/screenshot-062.png',NULL,0),
('2a4f87be-b9ed-4c68-901d-75071de02202','c1736001-ea4d-4c64-9383-dab2c3c9d114','screenshot','catalog/rabbit-and-steel/screenshot-064.png',NULL,1),
('2a4f87be-b9ed-4c68-901d-75071de02203','c1736001-ea4d-4c64-9383-dab2c3c9d114','screenshot','catalog/rabbit-and-steel/screenshot-061.png',NULL,2),
('2a4f87be-b9ed-4c68-901d-75071de02204','c1736001-ea4d-4c64-9383-dab2c3c9d114','trailer',NULL,'https://www.youtube.com/watch?v=mZfcz9XtYVQ',3)
ON CONFLICT (id) DO NOTHING;
COMMIT;
