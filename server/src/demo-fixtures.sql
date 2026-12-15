-- Synthetic local data; never run against a deployed database.
INSERT INTO public.genres(id, name, is_active) VALUES
  ('42000000-0000-0000-0000-000000000001','RPG',true),
  ('42000000-0000-0000-0000-000000000002','Стратегія',true),
  ('42000000-0000-0000-0000-000000000003','Старий жанр',false);
INSERT INTO public.platforms(id, name, is_active) VALUES
  ('43000000-0000-0000-0000-000000000001','ПК',true),
  ('43000000-0000-0000-0000-000000000002','PlayStation',true),
  ('43000000-0000-0000-0000-000000000003','Стара платформа',false);
INSERT INTO public.games(id,title,release_year,description,cover_path,developer,publisher,archived_at) VALUES
  ('41000000-0000-0000-0000-000000000001','Арена',2024,'Вигадана гра для тестування.','demo/arena.webp','Тестова студія',NULL,NULL),
  ('41000000-0000-0000-0000-000000000002','Брама',2024,'Вигадана гра для тестування.','demo/brama.webp',NULL,NULL,NULL),
  ('41000000-0000-0000-0000-000000000003','Ґанок',2024,'Вигадана гра для тестування.','demo/ganok.webp',NULL,NULL,NULL),
  ('41000000-0000-0000-0000-000000000004','Дельта',2023,'Вигадана гра для тестування.','demo/delta.webp',NULL,NULL,NULL),
  ('41000000-0000-0000-0000-000000000005','Таємний архів',2022,'Архівна тестова гра.','demo/archive.webp',NULL,NULL,'2025-02-01 00:00:00+00'),
  ('41000000-0000-0000-0000-000000000016','Знак %',2023,'Тест точного входження символу.','demo/percent.webp',NULL,NULL,NULL);
INSERT INTO public.games(id,title,release_year,description,cover_path)
SELECT ('41000000-0000-0000-0000-' || lpad(s.i::text,12,'0'))::uuid,
       'Світ ' || lpad(s.i::text,2,'0'), 2021, 'Тестова картка для пагінації.', 'demo/world.webp'
FROM generate_series(6,15) s(i);

INSERT INTO public.game_genres (game_id,genre_id)
SELECT id, '42000000-0000-0000-0000-000000000001' FROM public.games;
INSERT INTO public.game_genres VALUES
  ('41000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000002'),
  ('41000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000003'),
  ('41000000-0000-0000-0000-000000000003','42000000-0000-0000-0000-000000000002'),
  ('41000000-0000-0000-0000-000000000004','42000000-0000-0000-0000-000000000002');
INSERT INTO public.game_platforms (game_id,platform_id)
SELECT id, CASE WHEN id = '41000000-0000-0000-0000-000000000003'
             THEN '43000000-0000-0000-0000-000000000002'::uuid
             ELSE '43000000-0000-0000-0000-000000000001'::uuid END
FROM public.games;
INSERT INTO public.game_store_links (game_id,platform_id,store_name,url) VALUES
  ('41000000-0000-0000-0000-000000000001','43000000-0000-0000-0000-000000000001','steam','https://example.com/demo/steam'),
  ('41000000-0000-0000-0000-000000000001','43000000-0000-0000-0000-000000000001','epic','https://example.com/demo/epic');
INSERT INTO public.game_media (game_id,media_type,storage_path,external_url,sort_order) VALUES
  ('41000000-0000-0000-0000-000000000001','screenshot','demo/arena-shot.webp',NULL,0),
  ('41000000-0000-0000-0000-000000000001','trailer',NULL,'https://example.com/demo/trailer',1);
INSERT INTO auth.users (id)
SELECT ('44000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid FROM generate_series(1,20) s(i);
INSERT INTO public.users(id,auth_user_id,nickname,avatar_path)
SELECT ('45000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid,
       ('44000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid, 'Тестовий-' || i, 'demo/private-test-avatar.webp'
FROM generate_series(1,20) s(i);
UPDATE public.users SET nickname='PRIVATE_BLOCKED_NICK', blocked_at='2025-01-01 00:00:00+00',block_reason='PRIVATE_BLOCK_REASON'
WHERE id='45000000-0000-0000-0000-000000000012';
UPDATE public.users SET auth_user_id=NULL,nickname=NULL,avatar_path=NULL,deleted_at='2025-01-01 00:00:00+00'
WHERE id='45000000-0000-0000-0000-000000000016';

INSERT INTO public.reviews(user_id,game_id,body,overall_score,story_score,gameplay_score,created_at,updated_at)
SELECT ('45000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid,
       '41000000-0000-0000-0000-000000000001'::uuid, 'Видимий відгук ' || i,
       CASE WHEN i=1 THEN 0 ELSE 80 END,
       CASE WHEN i<=4 THEN 70 END,
       CASE WHEN i=1 THEN 0 WHEN i<=5 THEN 90 END,
       timestamptz '2025-01-01 00:00:00+00' + make_interval(days=>i),
       timestamptz '2025-01-01 00:00:00+00' + make_interval(days=>i)
FROM generate_series(1,12) s(i);

INSERT INTO public.reviews(user_id,game_id,body,overall_score,moderation_state,submitted_for_review_at,deleted_by_author_at) VALUES
  ('45000000-0000-0000-0000-000000000013','41000000-0000-0000-0000-000000000001','PRIVATE_HIDDEN',100,'hidden',NULL,NULL),
  ('45000000-0000-0000-0000-000000000014','41000000-0000-0000-0000-000000000001','PRIVATE_PENDING',100,'pending_review',now(),NULL),
  ('45000000-0000-0000-0000-000000000015','41000000-0000-0000-0000-000000000001',NULL,NULL,'visible',NULL,now()),
  ('45000000-0000-0000-0000-000000000016','41000000-0000-0000-0000-000000000001','PRIVATE_DELETED_AUTHOR',100,'visible',NULL,NULL);
INSERT INTO public.reviews(user_id,game_id,body,overall_score)
SELECT ('45000000-0000-0000-0000-' || lpad(u.i::text,12,'0'))::uuid, scored.game_id::uuid, 'Тестова оцінка', u.score
FROM (VALUES
    ('41000000-0000-0000-0000-000000000002', ARRAY[83,83,84,84,84]),
    ('41000000-0000-0000-0000-000000000003', ARRAY[84,84,84,85,85]),
    ('41000000-0000-0000-0000-000000000004', ARRAY[100,100,100,100]),
    ('41000000-0000-0000-0000-000000000005', ARRAY[80])
) scored(game_id,scores)
CROSS JOIN LATERAL unnest(scored.scores) WITH ORDINALITY AS u(score,i);
