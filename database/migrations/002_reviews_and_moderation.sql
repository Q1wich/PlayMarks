-- 002_reviews_and_moderation.sql
-- ER v3.1. Apply after 001_profiles_and_catalog.sql.
-- Constraints here cover one row, referential integrity and uniqueness.
-- Express checks roles, archive state, transitions and related audit targets.
BEGIN;

CREATE TABLE public.reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    game_id uuid NOT NULL REFERENCES public.games (id) ON DELETE RESTRICT,
    body text,
    overall_score smallint,
    story_score smallint,
    gameplay_score smallint,
    graphics_score smallint,
    technical_score smallint,
    atmosphere_score smallint,
    moderation_state text NOT NULL DEFAULT 'visible',
    submitted_for_review_at timestamptz,
    deleted_by_author_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT reviews_author_game_uq UNIQUE (user_id, game_id),
    CONSTRAINT reviews_moderation_state_ck CHECK (
        moderation_state IN ('visible', 'hidden', 'pending_review')
    ),
    CONSTRAINT reviews_scores_ck CHECK (
        (overall_score IS NULL OR overall_score BETWEEN 0 AND 100)
        AND (story_score IS NULL OR story_score BETWEEN 0 AND 100)
        AND (gameplay_score IS NULL OR gameplay_score BETWEEN 0 AND 100)
        AND (graphics_score IS NULL OR graphics_score BETWEEN 0 AND 100)
        AND (technical_score IS NULL OR technical_score BETWEEN 0 AND 100)
        AND (atmosphere_score IS NULL OR atmosphere_score BETWEEN 0 AND 100)
    ),
    CONSTRAINT reviews_content_ck CHECK (
        (deleted_by_author_at IS NULL AND body IS NOT NULL
            AND body ~ '[^[:space:]]' AND char_length(body) <= 5000
            AND overall_score IS NOT NULL)
        OR
        (deleted_by_author_at IS NOT NULL AND body IS NULL
            AND overall_score IS NULL AND story_score IS NULL AND gameplay_score IS NULL
            AND graphics_score IS NULL AND technical_score IS NULL AND atmosphere_score IS NULL)
    ),
    CONSTRAINT reviews_submission_ck CHECK (
        (submitted_for_review_at IS NOT NULL)
        = (deleted_by_author_at IS NULL AND moderation_state = 'pending_review')
    )
);

CREATE INDEX reviews_visible_game_idx ON public.reviews (game_id, created_at, id)
    WHERE moderation_state = 'visible' AND deleted_by_author_at IS NULL;

CREATE INDEX reviews_pending_queue_idx ON public.reviews (submitted_for_review_at, id)
    WHERE moderation_state = 'pending_review' AND deleted_by_author_at IS NULL;

CREATE TABLE public.reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    review_id uuid REFERENCES public.reviews (id) ON DELETE RESTRICT,
    reported_user_id uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    profile_part text,
    category text NOT NULL,
    explanation text,
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_by uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    resolved_at timestamptz,
    resolution text,
    CONSTRAINT reports_target_ck CHECK (
        (review_id IS NOT NULL AND reported_user_id IS NULL AND profile_part IS NULL)
        OR
        (review_id IS NULL AND reported_user_id IS NOT NULL AND profile_part IS NOT NULL
            AND profile_part IN ('nickname', 'avatar'))
    ),
    CONSTRAINT reports_category_ck CHECK (
        category IN ('harassment', 'spam', 'inappropriate', 'other')
    ),
    -- Express requires an explanation for other on submission; later redaction may clear it.
    CONSTRAINT reports_explanation_ck CHECK (
        explanation IS NULL OR char_length(explanation) <= 1000
    ),
    CONSTRAINT reports_status_ck CHECK (status IN ('pending', 'resolved')),
    CONSTRAINT reports_resolution_ck CHECK (
        (status = 'pending' AND resolved_by IS NULL AND resolved_at IS NULL AND resolution IS NULL)
        OR
        (status = 'resolved' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL
            AND resolution IS NOT NULL AND resolution IN ('action_taken', 'no_violation', 'content_removed'))
    )
);

CREATE UNIQUE INDEX reports_pending_review_uq ON public.reports (reporter_id, review_id)
    WHERE status = 'pending' AND review_id IS NOT NULL;

CREATE UNIQUE INDEX reports_pending_profile_uq ON public.reports (reporter_id, reported_user_id, profile_part)
    WHERE status = 'pending' AND reported_user_id IS NOT NULL;

CREATE INDEX reports_queue_idx ON public.reports (status, created_at, id);

CREATE TABLE public.game_proposals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    proposed_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    game_id uuid REFERENCES public.games (id) ON DELETE RESTRICT,
    kind text NOT NULL,
    proposed_data jsonb NOT NULL,
    base_revision integer,
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz,
    decided_by uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    decision_reason text,
    CONSTRAINT game_proposals_kind_ck CHECK (kind IN ('add', 'edit')),
    CONSTRAINT game_proposals_status_ck CHECK (
        status IN ('pending', 'approved', 'rejected', 'withdrawn', 'stale')
    ),
    CONSTRAINT game_proposals_data_ck CHECK (jsonb_typeof(proposed_data) = 'object'),
    CONSTRAINT game_proposals_game_ck CHECK (
        (kind = 'add' AND base_revision IS NULL AND status <> 'stale'
            AND ((game_id IS NOT NULL) = (status = 'approved')))
        OR
        (kind = 'edit' AND game_id IS NOT NULL AND base_revision IS NOT NULL AND base_revision > 0)
    ),
    CONSTRAINT game_proposals_closed_ck CHECK ((closed_at IS NOT NULL) = (status <> 'pending')),
    CONSTRAINT game_proposals_decider_ck CHECK (
        (decided_by IS NOT NULL) = (status IN ('approved', 'rejected'))
    ),
    CONSTRAINT game_proposals_reason_ck CHECK (
        decision_reason IS NULL OR
        (status IN ('approved', 'rejected') AND char_length(decision_reason) <= 1000)
    )
);

CREATE INDEX game_proposals_queue_idx ON public.game_proposals (status, created_at, id);

CREATE INDEX game_proposals_pending_revision_idx ON public.game_proposals (game_id, base_revision)
    WHERE kind = 'edit' AND status = 'pending';

CREATE TABLE public.ban_proposals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    proposed_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    target_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    reason text,
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz,
    decided_by uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    decision_reason text,
    CONSTRAINT ban_proposals_people_ck CHECK (proposed_by <> target_user_id),
    CONSTRAINT ban_proposals_status_ck CHECK (
        status IN ('pending', 'approved', 'rejected', 'withdrawn', 'target_deleted')
    ),
    CONSTRAINT ban_proposals_reason_ck CHECK (
        (status <> 'pending' OR (reason IS NOT NULL AND reason ~ '[^[:space:]]'))
        AND (reason IS NULL OR char_length(reason) <= 1000)
    ),
    CONSTRAINT ban_proposals_closed_ck CHECK ((closed_at IS NOT NULL) = (status <> 'pending')),
    CONSTRAINT ban_proposals_decider_ck CHECK (
        (decided_by IS NOT NULL) = (status IN ('approved', 'rejected'))
    ),
    CONSTRAINT ban_proposals_decision_reason_ck CHECK (
        decision_reason IS NULL OR
        (status IN ('approved', 'rejected') AND char_length(decision_reason) <= 1000)
    )
);

CREATE UNIQUE INDEX ban_proposals_pending_target_uq ON public.ban_proposals (target_user_id)
    WHERE status = 'pending';

CREATE INDEX ban_proposals_target_history_idx ON public.ban_proposals (target_user_id, created_at);
CREATE INDEX ban_proposals_queue_idx ON public.ban_proposals (status, created_at, id);

CREATE TABLE public.moderation_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_user_id uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    action text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    operation_id uuid NOT NULL,
    previous_state jsonb,
    new_state jsonb,
    reason text,
    target_user_id uuid REFERENCES public.users (id) ON DELETE RESTRICT,
    target_review_id uuid REFERENCES public.reviews (id) ON DELETE RESTRICT,
    target_game_id uuid REFERENCES public.games (id) ON DELETE RESTRICT,
    target_report_id uuid REFERENCES public.reports (id) ON DELETE RESTRICT,
    target_game_proposal_id uuid REFERENCES public.game_proposals (id) ON DELETE RESTRICT,
    target_ban_proposal_id uuid REFERENCES public.ban_proposals (id) ON DELETE RESTRICT,
    source_report_id uuid REFERENCES public.reports (id) ON DELETE RESTRICT,
    source_game_proposal_id uuid REFERENCES public.game_proposals (id) ON DELETE RESTRICT,
    source_ban_proposal_id uuid REFERENCES public.ban_proposals (id) ON DELETE RESTRICT,
    CONSTRAINT moderation_log_target_ck CHECK (
        num_nonnulls(target_user_id, target_review_id, target_game_id, target_report_id,
            target_game_proposal_id, target_ban_proposal_id) = 1
    ),
    CONSTRAINT moderation_log_source_ck CHECK (
        num_nonnulls(source_report_id, source_game_proposal_id, source_ban_proposal_id) <= 1
    ),
    -- System actions have no human actor; account_deleted itself has a human actor.
    CONSTRAINT moderation_log_actor_ck CHECK (
        (actor_user_id IS NULL) = (action IN (
            'proposal_closed_target_deleted', 'proposal_closed_author_deleted',
            'proposal_stale', 'auto_cleanup'
        ))
    ),
    CONSTRAINT moderation_log_action_ck CHECK (action IN (
        'proposal_closed_target_deleted', 'proposal_closed_author_deleted', 'proposal_stale', 'auto_cleanup',
        'review_hidden', 'review_hidden_in_batch', 'review_restored_from_batch',
        'review_submitted', 'review_submission_withdrawn',
        'review_recheck_approved', 'review_recheck_rejected',
        'nickname_reset', 'avatar_reset', 'user_blocked', 'user_unblocked',
        'moderator_granted', 'moderator_revoked', 'account_deleted', 'report_resolved',
        'game_added', 'game_updated', 'game_archived', 'game_restored',
        'game_proposal_approved', 'game_proposal_rejected',
        'ban_proposal_approved', 'ban_proposal_rejected', 'proposal_withdrawn'
    )),
    CONSTRAINT moderation_log_states_ck CHECK (
        (previous_state IS NULL OR jsonb_typeof(previous_state) = 'object')
        AND (new_state IS NULL OR jsonb_typeof(new_state) = 'object')
    ),
    CONSTRAINT moderation_log_reason_ck CHECK (reason IS NULL OR char_length(reason) <= 1000)
);

CREATE INDEX moderation_log_operation_idx ON public.moderation_log (operation_id, id);
CREATE INDEX moderation_log_review_idx ON public.moderation_log (target_review_id, id)
    WHERE target_review_id IS NOT NULL;
CREATE INDEX moderation_log_user_idx ON public.moderation_log (target_user_id, id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ban_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_log ENABLE ROW LEVEL SECURITY;

-- No client policies. Express owns transitions, archive checks, audit matching,
-- rating visibility, and the single account-cleanup transaction.
COMMIT;
