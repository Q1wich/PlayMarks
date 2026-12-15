BEGIN;
CREATE FUNCTION playmarks_private.catalog_replace(p_game uuid,d jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $f$
DECLARE g uuid; prev public.games%ROWTYPE;
BEGIN
 IF jsonb_typeof(d) IS DISTINCT FROM 'object'
 OR nullif(btrim(d->>'title'),'') IS NULL OR nullif(btrim(d->>'description'),'') IS NULL
 OR nullif(d->>'coverPath','') IS NULL OR coalesce(d->>'year','') !~ '^[0-9]{4}$'
 OR jsonb_typeof(d->'genres') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'genres')=0
 THEN RAISE EXCEPTION USING ERRCODE='CT400',MESSAGE='invalid_catalog'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(d->'genres') v
  WHERE NOT EXISTS(SELECT 1 FROM public.genres WHERE id=v::uuid AND is_active))
 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(d->'platforms') v
  WHERE NOT EXISTS(SELECT 1 FROM public.platforms WHERE id=v::uuid AND is_active))
 THEN RAISE EXCEPTION USING ERRCODE='CT400',MESSAGE='inactive_lookup'; END IF;
 IF EXISTS(SELECT 1 FROM public.games x WHERE lower(btrim(x.title))=lower(btrim(d->>'title')) AND x.id IS DISTINCT FROM p_game)
 THEN RAISE EXCEPTION USING ERRCODE='CT409',MESSAGE='game_exists'; END IF;
 IF p_game IS NULL THEN
 INSERT INTO public.games(title,release_year,description,cover_path,developer,publisher)
 VALUES(d->>'title',(d->>'year')::smallint,d->>'description',d->>'coverPath',d->>'developer',d->>'publisher')
 RETURNING id INTO g;
 ELSE
 UPDATE public.games SET title=d->>'title',release_year=(d->>'year')::smallint,
 description=d->>'description',cover_path=d->>'coverPath',developer=d->>'developer',publisher=d->>'publisher',
 catalog_revision=catalog_revision+1,updated_at=clock_timestamp() WHERE id=p_game RETURNING id INTO g;
 DELETE FROM public.game_store_links WHERE game_id=g;
 DELETE FROM public.game_genres WHERE game_id=g;
 DELETE FROM public.game_platforms WHERE game_id=g;
 DELETE FROM public.game_media WHERE game_id=g;
 END IF;
 INSERT INTO public.game_genres(game_id,genre_id) SELECT g,v::uuid FROM jsonb_array_elements_text(d->'genres') v;
 INSERT INTO public.game_platforms(game_id,platform_id) SELECT g,v::uuid FROM jsonb_array_elements_text(d->'platforms') v;
 INSERT INTO public.game_store_links(game_id,platform_id,store_name,url)
 SELECT g,(v->>'platformId')::uuid,v->>'store',v->>'url' FROM jsonb_array_elements(d->'stores') v;
 INSERT INTO public.game_media(game_id,media_type,storage_path,sort_order)
 SELECT g,'screenshot',v,i::int FROM jsonb_array_elements_text(d->'screenshots') WITH ORDINALITY AS s(v,i);
 IF d->>'trailer' IS NOT NULL THEN INSERT INTO public.game_media(game_id,media_type,external_url) VALUES(g,'trailer',d->>'trailer'); END IF;
 RETURN g;
END;
$f$;
REVOKE ALL ON FUNCTION playmarks_private.catalog_replace(uuid,jsonb) FROM PUBLIC;
CREATE FUNCTION playmarks_private.catalog_command(a uuid, op text, target uuid, d jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $f$
DECLARE actor public.users%ROWTYPE; g public.games%ROWTYPE; p public.game_proposals%ROWTYPE;
 gid uuid; pid uuid; rid uuid:=gen_random_uuid(); reason text; archived boolean; st text;
BEGIN
 SELECT * INTO actor FROM public.users WHERE auth_user_id=a AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND OR actor.blocked_at IS NOT NULL OR actor.role NOT IN ('admin','moderator') THEN
 RAISE EXCEPTION USING ERRCODE='CT403',MESSAGE='staff_required'; END IF;
 IF op='list' THEN
 RETURN jsonb_build_object('role',actor.role,'actorId',actor.id,
 'games',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'title',title,'archived',archived_at IS NOT NULL) ORDER BY title) FROM public.games),'[]'),
 'genres',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.genres WHERE is_active),'[]'),
 'platforms',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.platforms WHERE is_active),'[]'),
 'proposals',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC) FROM
  (SELECT id,kind,game_id,proposed_by,proposed_data,status,created_at FROM public.game_proposals
   WHERE (actor.role='admin' OR proposed_by=actor.id) ORDER BY created_at DESC LIMIT 100) q),'[]'));
 END IF;
 IF op='detail' THEN
 SELECT * INTO g FROM public.games WHERE id=target;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='CT404',MESSAGE='not_found'; END IF;
 RETURN jsonb_build_object('title',g.title,'year',g.release_year,'description',g.description,'coverPath',g.cover_path,
 'developer',g.developer,'publisher',g.publisher,'revision',g.catalog_revision,
 'genres',coalesce((SELECT jsonb_agg(genre_id) FROM public.game_genres WHERE game_id=g.id),'[]'),
 'platforms',coalesce((SELECT jsonb_agg(platform_id) FROM public.game_platforms WHERE game_id=g.id),'[]'),
 'stores',coalesce((SELECT jsonb_agg(jsonb_build_object('platformId',platform_id,'store',store_name,'url',url)) FROM public.game_store_links WHERE game_id=g.id),'[]'),
 'screenshots',coalesce((SELECT jsonb_agg(storage_path ORDER BY sort_order) FROM public.game_media WHERE game_id=g.id AND media_type='screenshot'),'[]'),
 'trailer',(SELECT external_url FROM public.game_media WHERE game_id=g.id AND media_type='trailer' ORDER BY sort_order,id LIMIT 1));
 END IF;
 IF op='asset' THEN RETURN '{}'::jsonb; END IF;
 PERFORM pg_advisory_xact_lock(649931102);
 IF op IN ('approve','reject','withdraw') THEN
 SELECT * INTO p FROM public.game_proposals WHERE id=target FOR UPDATE;
 IF NOT FOUND OR (actor.role<>'admin' AND p.proposed_by<>actor.id) THEN RAISE EXCEPTION USING ERRCODE='CT404',MESSAGE='not_found'; END IF;
 IF p.status<>'pending' THEN RAISE EXCEPTION USING ERRCODE='CT409',MESSAGE='proposal_closed'; END IF;
 IF op='withdraw' THEN
 IF p.proposed_by<>actor.id THEN RAISE EXCEPTION USING ERRCODE='CT403',MESSAGE='forbidden'; END IF;
 st:='withdrawn';
 ELSE
 IF actor.role<>'admin' THEN RAISE EXCEPTION USING ERRCODE='CT403',MESSAGE='forbidden'; END IF;
 st:=CASE WHEN op='approve' THEN 'approved' ELSE 'rejected' END;
 reason:=d->>'reason';
 END IF;
 IF st='approved' THEN
 IF p.kind='edit' THEN
 SELECT * INTO g FROM public.games WHERE id=p.game_id FOR UPDATE;
 IF g.catalog_revision<>p.base_revision THEN st:='stale'; END IF;
 END IF;
 IF st='approved' THEN gid:=playmarks_private.catalog_replace(p.game_id,p.proposed_data); END IF;
 END IF;
 UPDATE public.game_proposals SET status=st,game_id=coalesce(gid,p.game_id),closed_at=clock_timestamp(),
 decided_by=CASE WHEN st IN ('approved','rejected') THEN actor.id END,
 decision_reason=CASE WHEN st IN ('approved','rejected') THEN reason END WHERE id=target;
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_game_proposal_id,previous_state,new_state,reason)
 VALUES(CASE WHEN st<>'stale' THEN actor.id END,CASE st WHEN 'approved' THEN 'game_proposal_approved'
 WHEN 'rejected' THEN 'game_proposal_rejected' WHEN 'withdrawn' THEN 'proposal_withdrawn' ELSE 'proposal_stale' END,
 rid,target,'{"status":"pending"}',jsonb_build_object('status',st),CASE WHEN st IN ('approved','rejected') THEN reason END);
 IF st='approved' THEN
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_game_id,source_game_proposal_id,new_state)
 VALUES(actor.id,CASE WHEN p.kind='add' THEN 'game_added' ELSE 'game_updated' END,rid,gid,target,
 jsonb_build_object('revision',(SELECT catalog_revision FROM public.games WHERE id=gid)));
 END IF;
 RETURN jsonb_build_object('status',st,'gameId',gid);
 END IF;
 IF target IS NOT NULL THEN
 SELECT * INTO g FROM public.games WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='CT404',MESSAGE='not_found'; END IF;
 END IF;
 IF op IN ('apply','propose') THEN
 IF (op='apply') <> (actor.role='admin') THEN RAISE EXCEPTION USING ERRCODE='CT403',MESSAGE='forbidden'; END IF;
 IF target IS NOT NULL AND (d->>'revision')::int IS DISTINCT FROM g.catalog_revision
 THEN RAISE EXCEPTION USING ERRCODE='CT409',MESSAGE='stale_revision'; END IF;
 IF op='propose' THEN
 INSERT INTO public.game_proposals(proposed_by,game_id,kind,base_revision,proposed_data)
 VALUES(actor.id,target,CASE WHEN target IS NULL THEN 'add' ELSE 'edit' END,g.catalog_revision,d) RETURNING id INTO pid;
 RETURN jsonb_build_object('id',pid,'status','pending');
 END IF;
 gid:=playmarks_private.catalog_replace(target,d);
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_game_id,previous_state,new_state)
 VALUES(actor.id,CASE WHEN target IS NULL THEN 'game_added' ELSE 'game_updated' END,rid,gid,
 CASE WHEN target IS NOT NULL THEN jsonb_build_object('revision',g.catalog_revision) END,
 jsonb_build_object('revision',(SELECT catalog_revision FROM public.games WHERE id=gid)));
 RETURN jsonb_build_object('gameId',gid);
 END IF;
 IF op IN ('archive','restore') AND target IS NOT NULL THEN
 IF actor.role<>'admin' THEN RAISE EXCEPTION USING ERRCODE='CT403',MESSAGE='forbidden'; END IF;
 archived:=op='archive';
 IF (g.archived_at IS NOT NULL)<>archived THEN
 UPDATE public.games SET archived_at=CASE WHEN archived THEN clock_timestamp() END,
 catalog_revision=catalog_revision+1,updated_at=clock_timestamp() WHERE id=target;
 INSERT INTO public.moderation_log(actor_user_id,action,operation_id,target_game_id,previous_state,new_state)
 VALUES(actor.id,CASE WHEN archived THEN 'game_archived' ELSE 'game_restored' END,rid,target,
 jsonb_build_object('archived',NOT archived),jsonb_build_object('archived',archived));
 END IF;
 RETURN jsonb_build_object('archived',archived);
 END IF;
 RAISE EXCEPTION USING ERRCODE='CT400',MESSAGE='invalid_catalog';
END;
$f$;
REVOKE ALL ON FUNCTION playmarks_private.catalog_command(uuid,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION playmarks_private.catalog_command(uuid,text,uuid,jsonb) TO playmarks_write;
COMMIT;
