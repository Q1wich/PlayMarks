-- TEST DATA ONLY. Apply to game-reviews-dev, never to a production environment.
-- Store links are the sources for game metadata and local covers. Minecraft year is the original release.
-- https://www.minecraft.net/en-us/about-minecraft
-- Fictional reviews and non-login identities. Stable UUIDs make the seed safe to rerun.
BEGIN;
CREATE TEMP TABLE seed_games (
 seq integer, slug text, title text, year smallint, dev text, pub text, description text,
 genres text, store text, url text, note1 text, note2 text, note3 text, qty integer, score integer,
 id uuid GENERATED ALWAYS AS (('643c0000-62cf-494d-8602-' || lpad(seq::text,12,'0'))::uuid) STORED
) ON COMMIT DROP;
INSERT INTO seed_games(seq,slug,title,year,dev,pub,description,genres,store,url,note1,note2,note3,qty,score) VALUES
(1,'dota-2','Dota 2',2013,'Valve','Valve','Командна гра 5 на 5. Гравці обирають героїв, збирають предмети й намагаються знищити ворожий трон.','Екшн|Стратегія|MOBA','steam','https://store.steampowered.com/app/570/','Вирішальні бійки за Рошана чудово показують різницю між хорошим і слабким макро.','Глибина героїв затягує, але поріг входу для новачка дуже високий.','Подобається, що навіть після важкої лінії можна повернутися в гру грамотними рішеннями.',10,85),
(2,'stellaris','Stellaris',2016,'Paradox Development Studio','Paradox Interactive','Космічна стратегія про дослідження галактики, розвиток імперії та дипломатію з її сусідами.','Стратегія|Симулятор','steam','https://store.steampowered.com/app/281990/','Найцікавіше спостерігати, як маленька колонія перетворюється на галактичну державу.','У середині партії темп для мене просідає, зате початок захоплює.','Люблю, коли перша зустріч із сусідами ламає весь початковий план.',8,79),
(3,'celeste','Celeste',2018,'Maddy Makes Games Inc.; Extremely OK Games','Maddy Makes Games Inc.','Платформер про сходження Мадлен на гору. Кожна кімната перевіряє точність стрибків і вміння використовувати ривок.','Інді|Платформер','steam','https://store.steampowered.com/app/504230/','Швидкі перезапуски роблять складні кімнати чесними: помилився й одразу спробував ще раз.','Музика добре тримає настрій, навіть коли проходиш одну кімнату двадцятий раз.','Не всі бонусні рівні для мене, але основна кампанія тримає темп до кінця.',7,90),
(4,'hollow-knight','Hollow Knight',2017,'Team Cherry','Team Cherry','Досліджуй підземне королівство Галлоунест, знаходь нові здібності й відкривай проходи між його старими районами.','Екшн|Пригоди|Інді|Метроїдванія','steam','https://store.steampowered.com/app/367520/','Перше повернення у знайомий район з новою здібністю приносить особливе задоволення.','Деякі пробіжки до босів могли б бути коротшими.','Атмосфера Дощового міста лишилася в пам’яті довше, ніж окремі бої.',9,88),
(5,'silksong','Hollow Knight: Silksong',2025,'Team Cherry','Team Cherry','Горнет мандрує незнайомим королівством Фарлум. Швидкі бої поєднуються з пошуком маршрутів і нових інструментів.','Екшн|Пригоди|Інді|Метроїдванія','steam','https://store.steampowered.com/app/1030300/','За Горнет цікаво грати насамперед через її швидкість і рухливість.','Не всі випробування здалися мені однаково чесними, але рух відчувається чудово.','Мені сподобалося, як різні інструменти змінюють підхід до важких боїв.',8,86),
(6,'civilization-v','Sid Meier''s Civilization V',2010,'Firaxis Games','2K','Покрокова стратегія, у якій цивілізації розвивають міста, змагаються за ресурси й обирають шлях до перемоги.','Стратегія','steam','https://store.steampowered.com/app/8930/','Правило однієї бойової одиниці на клітинку робить розташування армії важливою частиною бою.','Політичний і культурний розвиток подобаються більше, ніж затяжні війни під кінець партії.','Знову почав нову партію після фрази «ще один хід».',6,84),
(7,'nine-sols','Nine Sols',2024,'RedCandleGames','RedCandleGames','Мальований 2D-екшн із боями на парирування. Герой І намагається здолати дев’ятьох правителів Нового Куньлуня.','Екшн|Інді|Метроїдванія','steam','https://store.steampowered.com/app/1809540/','Коли вловлюєш ритм парирувань, складний бій починає відчуватися як танець.','Мені знадобилося більше часу звикнути до таймінгів, ніж до самої карти.','Поєднання футуризму й китайської міфології відрізняє світ від інших метроїдваній.',5,87),
(8,'baldurs-gate-3','Baldur''s Gate 3',2023,'Larian Studios','Larian Studios','Рольова гра за правилами Dungeons & Dragons із покроковими боями. Вибір у діалогах та вчинках змінює розвиток пригоди.','Пригоди|Рольова гра','steam','https://store.steampowered.com/app/1086940/','Найкраще працюють моменти, коли дивне рішення справді знаходить відгук у світі.','З інвентарем групи я провів більше часу, ніж хотілося б.','Спільне проходження створює історії, яких не планував жоден із гравців.',10,93),
(9,'lies-of-p','Lies of P',2023,'NEOWIZ','NEOWIZ','У місті Крат лялька Піноккіо протистоїть механічним ворогам. Гра поєднує точні блоки з можливістю комбінувати частини зброї.','Екшн|Рольова гра','steam','https://store.steampowered.com/app/1627720/','Збирання зброї дало привід експериментувати замість бігати весь час із тим самим клинком.','Таймінг ідеального блоку суворий, особливо коли бос навмисно затримує удар.','Механічні вороги й похмурі вулиці Крата добре працюють разом.',7,83),
(10,'minecraft','Minecraft',2011,'Mojang Studios','Xbox Game Studios','Гра-пісочниця з блоковим світом. Тут можна будувати, досліджувати, виживати або створювати власні механізми.','Пригоди|Пісочниця','xbox','https://www.xbox.com/uk-UA/games/store/minecraft-java-bedrock-edition-for-pc/9NXP44L49SHJ','У творчому режимі перетворив маленьку ідею на базу, яку будував цілий тиждень.','Без власної мети виживання швидко стає повторенням уже знайомих дій.','З друзями навіть звичайний похід по ресурси перетворюється на пригоду.',9,89),
(11,'nioh-2','Nioh 2 – The Complete Edition',2020,'Team NINJA','KOEI TECMO GAMES','Екшн-гра про напівйокая в Японії доби Сенґоку. У боях важливі стійки, контроль витривалості й здібності йокаїв. На ПК повне видання вийшло 2021 року.','Екшн|Рольова гра','steam','https://store.steampowered.com/app/1325200/','Зміна стійок і відновлення кі роблять бої значно цікавішими за просте ухилення.','Кількість спорядження після місії часом більше втомлює, ніж тішить.','Бойова система розкрилася для мене лише тоді, коли перестав триматися однієї стійки.',6,82),
(12,'olden-era','Heroes of Might and Magic: Olden Era',2026,'Unfrozen','Hooded Horse','Покрокова фентезійна стратегія з розвитком міст, героями та тактичними боями. У 2026 році гра вийшла в ранньому доступі.','Стратегія|Рольова гра','steam','https://store.steampowered.com/app/3105440/','Приємно знову планувати маршрут героя навколо ресурсів і нейтральних загонів.','Оцінюю саме ранній доступ: цікаво, але потенціал ще не весь реалізований.','Подобається, що різні фракції заохочують зовсім різні плани на перший тиждень.',5,78);
DO $seed_guard$
BEGIN
 IF EXISTS (SELECT 1 FROM seed_games s JOIN public.games g
 ON g.id=s.id OR lower(btrim(g.title))=lower(btrim(s.title))
 WHERE g.id<>s.id OR g.title<>s.title) THEN
   RAISE EXCEPTION 'Demo catalog identity collision; no data was changed';
 END IF;
END
$seed_guard$;
INSERT INTO public.genres(name)
SELECT DISTINCT unnest(string_to_array(genres,'|')) FROM seed_games ON CONFLICT DO NOTHING;
INSERT INTO public.platforms(name) VALUES ('ПК (Windows)') ON CONFLICT DO NOTHING;
INSERT INTO public.games(id,title,release_year,description,cover_path,developer,publisher)
SELECT id,title,year,description,'catalog/'||slug||'/cover.jpg',dev,pub FROM seed_games
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.game_genres(game_id,genre_id)
SELECT s.id,g.id FROM seed_games s
JOIN public.genres g ON lower(btrim(g.name))=ANY(string_to_array(lower(s.genres),'|'))
ON CONFLICT DO NOTHING;
INSERT INTO public.game_platforms(game_id,platform_id)
SELECT s.id,p.id FROM seed_games s CROSS JOIN public.platforms p WHERE lower(btrim(p.name))='пк (windows)'
ON CONFLICT DO NOTHING;
INSERT INTO public.game_store_links(game_id,platform_id,store_name,url)
SELECT s.id,p.id,s.store,s.url FROM seed_games s CROSS JOIN public.platforms p WHERE lower(btrim(p.name))='пк (windows)'
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE seed_reviewers ON COMMIT DROP AS
 SELECT n, ('643c0001-62cf-494d-8602-'||lpad(n::text,12,'0'))::uuid AS auth_id,
 ('643c0002-62cf-494d-8602-'||lpad(n::text,12,'0'))::uuid AS id,
 'Демо-гравець '||lpad(n::text,2,'0') AS nickname
 FROM generate_series(1,10) n;
INSERT INTO auth.users(id,raw_app_meta_data)
SELECT auth_id,'{"coursework_fixture":"catalog_reviews_v1"}'::jsonb FROM seed_reviewers
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.users(id,auth_user_id,nickname)
SELECT id,auth_id,nickname FROM seed_reviewers ON CONFLICT (id) DO NOTHING;
DO $seed_guard$
BEGIN
 IF EXISTS (SELECT 1 FROM seed_reviewers s
 LEFT JOIN auth.users a ON a.id=s.auth_id LEFT JOIN public.users u ON u.id=s.id
 WHERE a.raw_app_meta_data->>'coursework_fixture' IS DISTINCT FROM 'catalog_reviews_v1'
    OR u.auth_user_id IS DISTINCT FROM s.auth_id OR u.nickname IS DISTINCT FROM s.nickname
    OR u.role IS DISTINCT FROM 'user' OR u.blocked_at IS NOT NULL OR u.deleted_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Demo reviewer identity collision; no data was changed';
 END IF;
END
$seed_guard$;
INSERT INTO public.reviews(user_id,game_id,body,overall_score,story_score,gameplay_score,graphics_score,technical_score,atmosphere_score,created_at,updated_at)
SELECT r.id,s.id,'[Тестовий відгук] ' || CASE r.n
 WHEN 1 THEN s.note1 WHEN 2 THEN s.note2 WHEN 3 THEN s.note3
 WHEN 4 THEN s.note1||' Пройшов би ще раз.'
 WHEN 5 THEN s.note2||' Утім радше рекомендую.'
 WHEN 6 THEN s.note3||' Спочатку не очікував, що так затягне.'
 WHEN 7 THEN 'Зайшло не з першого разу. '||s.note1
 WHEN 8 THEN s.note2||' Через це брав паузи між сесіями.'
 WHEN 9 THEN 'Повернувся до гри через кілька тижнів. '||s.note3
 ELSE 'Після кількох вечорів враження змішані. '||s.note2 END,
 v.total, CASE WHEN r.n%3<>0 AND s.slug NOT IN ('dota-2','minecraft','civilization-v') THEN LEAST(100,v.total+3) END,
 LEAST(100,v.total+5), LEAST(100,v.total+CASE WHEN r.n%2=0 THEN 2 ELSE -3 END),
 v.total-4, CASE WHEN r.n<>3 THEN LEAST(100,v.total+7) END,
 TIMESTAMPTZ '2026-12-10 12:00:00+00' + r.n*INTERVAL '17 minutes',
 TIMESTAMPTZ '2026-12-10 12:00:00+00' + r.n*INTERVAL '17 minutes'
FROM seed_games s JOIN seed_reviewers r ON r.n<=s.qty
CROSS JOIN LATERAL (SELECT LEAST(100,s.score+(ARRAY[4,-13,6,-4,1,8,-9,3,-2,7])[r.n]) AS total) v
ON CONFLICT ON CONSTRAINT reviews_author_game_uq DO NOTHING;
DO $seed_guard$
BEGIN
 IF EXISTS (SELECT 1 FROM seed_games s
 WHERE s.qty<>(SELECT count(*) FROM public.reviews r JOIN seed_reviewers u ON u.id=r.user_id
 WHERE r.game_id=s.id AND r.moderation_state='visible' AND r.deleted_by_author_at IS NULL
 AND starts_with(r.body,'[Тестовий відгук] '))) THEN
  RAISE EXCEPTION 'Seed review count mismatch; no data was changed';
 END IF;
END
$seed_guard$;
COMMIT;
