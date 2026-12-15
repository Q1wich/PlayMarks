-- Verified release platforms for the 13-game PlayMarks demo catalogue, Dec 2026.
-- Run after seed 003 and migration 014. Keep existing links and relationships.
-- Rabbit & Steel: Windows only (Steam). Olden Era: Windows only, plus the Xbox PC storefront.
-- Celeste: Xbox One was released (Xbox Wire, 2018); no current purchase link is asserted.
-- Minecraft uses the currently maintained Java/Bedrock editions, not retired Legacy Console versions.
BEGIN;
CREATE TEMP TABLE platform_import(game_id uuid, platform text, store text, url text) ON COMMIT DROP;
INSERT INTO platform_import VALUES
('643c0000-62cf-494d-8602-000000000001','macOS','steam','https://store.steampowered.com/app/570/'),
('643c0000-62cf-494d-8602-000000000001','Linux','steam','https://store.steampowered.com/app/570/'),
('643c0000-62cf-494d-8602-000000000002','macOS','steam','https://store.steampowered.com/app/281990/'),
('643c0000-62cf-494d-8602-000000000002','Linux','steam','https://store.steampowered.com/app/281990/'),
('643c0000-62cf-494d-8602-000000000002','PlayStation 4','playstation','https://store.playstation.com/en-us/concept/227469/'),
('643c0000-62cf-494d-8602-000000000002','PlayStation 5','playstation','https://store.playstation.com/en-us/product/UP4139-PPSA27597_00-STELLARISBASEPS5'),
('643c0000-62cf-494d-8602-000000000002','Xbox One','xbox','https://www.xbox.com/en-US/games/store/stellaris/BWL72GR7Z7GK'),
('643c0000-62cf-494d-8602-000000000002','Xbox Series X|S','xbox','https://www.xbox.com/en-US/games/store/stellaris-console-edition-x-s/9mw2x7fq4zg9'),
('643c0000-62cf-494d-8602-000000000003','macOS','steam','https://store.steampowered.com/app/504230/'),
('643c0000-62cf-494d-8602-000000000003','Linux','steam','https://store.steampowered.com/app/504230/'),
('643c0000-62cf-494d-8602-000000000003','PlayStation 4','playstation','https://store.playstation.com/uk-ua/product/EP2120-CUSA11235_00-CELESTEXXCELESTE'),
('643c0000-62cf-494d-8602-000000000003','Xbox One',NULL,NULL),
('643c0000-62cf-494d-8602-000000000003','Nintendo Switch','nintendo','https://www.nintendo.com/us/store/products/celeste-switch/'),
('643c0000-62cf-494d-8602-000000000004','macOS','steam','https://store.steampowered.com/app/367520/'),
('643c0000-62cf-494d-8602-000000000004','Linux','steam','https://store.steampowered.com/app/367520/'),
('643c0000-62cf-494d-8602-000000000004','PlayStation 4','playstation','https://store.playstation.com/uk-ua/concept/232654'),
('643c0000-62cf-494d-8602-000000000004','PlayStation 5','playstation','https://store.playstation.com/uk-ua/concept/232654'),
('643c0000-62cf-494d-8602-000000000004','Xbox One','xbox','https://www.xbox.com/uk-UA/games/store/hollow-knight-voidheart-edition/9mw9469v91lm'),
('643c0000-62cf-494d-8602-000000000004','Xbox Series X|S','xbox','https://www.xbox.com/uk-UA/games/store/hollow-knight-voidheart-edition/9mw9469v91lm'),
('643c0000-62cf-494d-8602-000000000004','Nintendo Switch','nintendo','https://www.nintendo.com/us/store/products/hollow-knight-switch/'),
('643c0000-62cf-494d-8602-000000000004','Nintendo Switch 2','nintendo','https://www.nintendo.com/en-gb/Games/Nintendo-Switch-2-Edition/Hollow-Knight-Nintendo-Switch-2-Edition-3016593.html'),
('643c0000-62cf-494d-8602-000000000005','macOS','steam','https://store.steampowered.com/app/1030300/'),
('643c0000-62cf-494d-8602-000000000005','Linux','steam','https://store.steampowered.com/app/1030300/'),
('643c0000-62cf-494d-8602-000000000005','PlayStation 4','playstation','https://store.playstation.com/uk-ua/concept/10005908'),
('643c0000-62cf-494d-8602-000000000005','PlayStation 5','playstation','https://store.playstation.com/uk-ua/concept/10005908'),
('643c0000-62cf-494d-8602-000000000005','Xbox One','xbox','https://www.xbox.com/en-us/games/store/p/9N116V0599HB'),
('643c0000-62cf-494d-8602-000000000005','Xbox Series X|S','xbox','https://www.xbox.com/en-us/games/store/p/9N116V0599HB'),
('643c0000-62cf-494d-8602-000000000005','Nintendo Switch','nintendo','https://www.nintendo.com/us/store/products/hollow-knight-silksong-switch/'),
('643c0000-62cf-494d-8602-000000000005','Nintendo Switch 2','nintendo','https://www.nintendo.com/us/store/products/70010000105851/'),
('643c0000-62cf-494d-8602-000000000006','macOS','steam','https://store.steampowered.com/app/8930/'),
('643c0000-62cf-494d-8602-000000000006','Linux','steam','https://store.steampowered.com/app/8930/'),
('643c0000-62cf-494d-8602-000000000007','macOS','steam','https://store.steampowered.com/app/1809540/'),
('643c0000-62cf-494d-8602-000000000007','PlayStation 4','playstation','https://store.playstation.com/uk-ua/product/JP4443-PPSA25414_00-0905368681809535'),
('643c0000-62cf-494d-8602-000000000007','PlayStation 5','playstation','https://store.playstation.com/uk-ua/product/JP4443-PPSA25414_00-0905368681809535'),
('643c0000-62cf-494d-8602-000000000007','Xbox One','xbox','https://www.xbox.com/en-US/games/store/-/9N3LGKGF3CC2'),
('643c0000-62cf-494d-8602-000000000007','Xbox Series X|S','xbox','https://www.xbox.com/en-US/games/store/-/9N3LGKGF3CC2'),
('643c0000-62cf-494d-8602-000000000007','Nintendo Switch','nintendo','https://www.nintendo.com/us/store/products/nine-sols-switch/'),
('643c0000-62cf-494d-8602-000000000008','macOS','steam','https://store.steampowered.com/app/1086940/'),
('643c0000-62cf-494d-8602-000000000008','Steam Deck','steam','https://store.steampowered.com/app/1086940/'),
('643c0000-62cf-494d-8602-000000000008','PlayStation 5','playstation','https://store.playstation.com/en-gb/product/EP3383-PPSA14002_00-0872837811678079/'),
('643c0000-62cf-494d-8602-000000000008','Xbox Series X|S','xbox','https://www.xbox.com/uk-UA/games/store/baldurs-gate-3/9nd58lqtg09t'),
('643c0000-62cf-494d-8602-000000000009','macOS','steam','https://store.steampowered.com/app/1627720/'),
('643c0000-62cf-494d-8602-000000000009','macOS','app_store','https://apps.apple.com/ua/app/lies-of-p/id6459738231'),
('643c0000-62cf-494d-8602-000000000009','PlayStation 4','playstation','https://store.playstation.com/uk-ua/concept/10006052'),
('643c0000-62cf-494d-8602-000000000009','PlayStation 5','playstation','https://store.playstation.com/uk-ua/concept/10006052'),
('643c0000-62cf-494d-8602-000000000009','Xbox One','xbox','https://www.xbox.com/en-us/games/store/p/9PCM4CMTPPGC'),
('643c0000-62cf-494d-8602-000000000009','Xbox Series X|S','xbox','https://www.xbox.com/en-us/games/store/p/9PCM4CMTPPGC'),
('643c0000-62cf-494d-8602-000000000009','Nintendo Switch 2','nintendo','https://www.nintendo.com/en-gb/Games/Nintendo-Switch-2-games/Lies-of-P-Complete-Edition-3109443.html'),
('643c0000-62cf-494d-8602-000000000010','macOS','official','https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc'),
('643c0000-62cf-494d-8602-000000000010','Linux','official','https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc'),
('643c0000-62cf-494d-8602-000000000010','Xbox One','xbox','https://www.xbox.com/en-US/games/store/minecraft/9mvxmvt8zkwc/0010/B0TB8R0WPQGG'),
('643c0000-62cf-494d-8602-000000000010','Xbox Series X|S','xbox','https://www.xbox.com/en-US/games/store/minecraft/9mvxmvt8zkwc/0010/B0TB8R0WPQGG'),
('643c0000-62cf-494d-8602-000000000010','PlayStation 4','playstation','https://store.playstation.com/en-us/product/UP4433-CUSA00744_00-MINECRAFTPS40001'),
('643c0000-62cf-494d-8602-000000000010','PlayStation 5','playstation','https://store.playstation.com/en-us/product/UP4433-PPSA17221_00-MINECRAFTPS50000'),
('643c0000-62cf-494d-8602-000000000010','Nintendo Switch','nintendo','https://www.nintendo.com/en-gb/Games/Nintendo-Switch-games/Minecraft-1386505.html'),
('643c0000-62cf-494d-8602-000000000010','Nintendo Switch 2','nintendo','https://www.nintendo.com/en-gb/Games/Nintendo-Switch-2-games/Minecraft-3212505.html'),
('643c0000-62cf-494d-8602-000000000010','Android','google_play','https://play.google.com/store/apps/details?id=com.mojang.minecraftpe'),
('643c0000-62cf-494d-8602-000000000010','ChromeOS','google_play','https://play.google.com/store/apps/details?id=com.mojang.minecraftpe'),
('643c0000-62cf-494d-8602-000000000010','iOS / iPadOS','app_store','https://apps.apple.com/ua/app/minecraft-dream-it-build-it/id479516143'),
('643c0000-62cf-494d-8602-000000000010','Fire OS','official','https://www.minecraft.net/en-us/article/parents--guide-minecraft'),
('643c0000-62cf-494d-8602-000000000011','PlayStation 4','playstation','https://store.playstation.com/uk-ua/product/EP9000-PPSA02486_00-NIOH2CE000000000'),
('643c0000-62cf-494d-8602-000000000011','PlayStation 5','playstation','https://store.playstation.com/uk-ua/product/EP9000-PPSA02486_00-NIOH2CE000000000'),
('643c0000-62cf-494d-8602-000000000012','ПК (Windows)','xbox','https://www.xbox.com/uk-UA/games/store/heroes-of-might-and-magic-olden-era-game-preview/9P2TFCCRKMRD');
DO $verify$
BEGIN
 IF (SELECT count(DISTINCT g.id) FROM public.games g JOIN platform_import x ON x.game_id=g.id) <> 12
 THEN RAISE EXCEPTION 'Run the 12-game demo seed first'; END IF;
END;
$verify$;
INSERT INTO public.platforms(name)
 SELECT DISTINCT platform FROM platform_import ON CONFLICT DO NOTHING;
CREATE TEMP TABLE platform_changed(game_id uuid PRIMARY KEY) ON COMMIT DROP;
WITH added AS (
 INSERT INTO public.game_platforms(game_id,platform_id)
 SELECT DISTINCT x.game_id,p.id FROM platform_import x JOIN public.platforms p ON lower(btrim(p.name))=lower(x.platform)
 ON CONFLICT DO NOTHING RETURNING game_id
)
INSERT INTO platform_changed SELECT DISTINCT game_id FROM added ON CONFLICT DO NOTHING;
WITH added AS (
 INSERT INTO public.game_store_links(game_id,platform_id,store_name,url)
 SELECT x.game_id,p.id,x.store,x.url FROM platform_import x JOIN public.platforms p ON lower(btrim(p.name))=lower(x.platform)
 WHERE x.store IS NOT NULL ON CONFLICT DO NOTHING RETURNING game_id
)
INSERT INTO platform_changed SELECT DISTINCT game_id FROM added ON CONFLICT DO NOTHING;
UPDATE public.games g SET catalog_revision=catalog_revision+1,updated_at=clock_timestamp()
WHERE g.id IN (SELECT game_id FROM platform_changed);
COMMIT;
