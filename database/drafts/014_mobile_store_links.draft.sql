-- Keep the original storefront choices and add official mobile and publisher stores.
BEGIN;
ALTER TABLE public.game_store_links DROP CONSTRAINT game_store_links_store_ck;
ALTER TABLE public.game_store_links ADD CONSTRAINT game_store_links_store_ck CHECK (
    store_name IN ('steam','epic','gog','playstation','xbox','nintendo','app_store','google_play','official')
);
COMMIT;
