-- Rabbit and Steel: first real catalogue entry for game-reviews-dev.
-- Source: https://store.steampowered.com/app/2132850/Rabbit_and_Steel/
-- No reviews or ratings are seeded.
BEGIN;
INSERT INTO public.genres (name) VALUES ('Екшн'), ('Пригоди'), ('Інді'), ('Рольова гра')
ON CONFLICT DO NOTHING;
INSERT INTO public.platforms (name) VALUES ('ПК (Windows)') ON CONFLICT DO NOTHING;

INSERT INTO public.games (id, title, release_year, description, cover_path, developer, publisher)
VALUES ('c1736001-ea4d-4c64-9383-dab2c3c9d114', 'Rabbit and Steel', 2024,
'Кооперативний екшн-рогалик для 1–4 гравців. Обирай клас, збирай спорядження й долай босів, чиї механіки нагадують рейди в MMO. У команді потрібно узгоджувати дії з друзями, а в одиночному режимі спільні механіки замінюють щільні хвилі снарядів. Мета забігу — дістатися до Місячної вершини.',
'catalog/rabbit-and-steel/cover.jpg', 'mino_dev', 'mino_dev')
ON CONFLICT (id) DO NOTHING;

DO $guard$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.games WHERE id='c1736001-ea4d-4c64-9383-dab2c3c9d114' AND title='Rabbit and Steel')
       OR EXISTS (SELECT 1 FROM public.games WHERE lower(btrim(title))='rabbit and steel' AND id<>'c1736001-ea4d-4c64-9383-dab2c3c9d114')
    THEN RAISE EXCEPTION 'Rabbit and Steel already exists with a different identity or the chosen ID is occupied'; END IF;
END;
$guard$;

INSERT INTO public.game_genres (game_id, genre_id)
SELECT 'c1736001-ea4d-4c64-9383-dab2c3c9d114', id FROM public.genres WHERE lower(btrim(name)) IN ('екшн','пригоди','інді','рольова гра')
ON CONFLICT DO NOTHING;
INSERT INTO public.game_platforms (game_id, platform_id)
SELECT 'c1736001-ea4d-4c64-9383-dab2c3c9d114', id FROM public.platforms WHERE lower(btrim(name)) = 'пк (windows)'
ON CONFLICT DO NOTHING;
INSERT INTO public.game_store_links (game_id, platform_id, store_name, url)
SELECT 'c1736001-ea4d-4c64-9383-dab2c3c9d114', id, 'steam', 'https://store.steampowered.com/app/2132850/Rabbit_and_Steel/'
FROM public.platforms WHERE lower(btrim(name)) = 'пк (windows)'
ON CONFLICT DO NOTHING;
COMMIT;
