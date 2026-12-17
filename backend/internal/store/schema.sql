CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issuer text NOT NULL,
    subject text NOT NULL,
    username text NOT NULL UNIQUE CHECK (username = lower(username)),
    UNIQUE (issuer, subject)
);

CREATE TABLE IF NOT EXISTS capsules (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id),
    recipient_id uuid REFERENCES users(id),
    title text NOT NULL,
    message text NOT NULL,
    visibility text NOT NULL CHECK (visibility IN ('public', 'private')),
    discovery_mode text NOT NULL CHECK (discovery_mode IN ('pin', 'radar')),
    center geography(Point, 4326) NOT NULL,
    radius_m integer NOT NULL CHECK (radius_m BETWEEN 20 AND 500),
    unlock_at timestamptz NOT NULL,
    sealed_at timestamptz,
    time_reached_at timestamptz,
    CHECK ((visibility = 'private') = (recipient_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS capsules_center_idx ON capsules USING gist (center) WHERE sealed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS capsules_recipient_idx ON capsules (recipient_id) WHERE sealed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS capsules_due_idx ON capsules (unlock_at) WHERE sealed_at IS NOT NULL AND time_reached_at IS NULL;

CREATE TABLE IF NOT EXISTS capsule_invitations (
    capsule_id uuid PRIMARY KEY REFERENCES capsules(id),
    code_hash bytea NOT NULL UNIQUE CHECK (octet_length(code_hash) = 32),
    expected_username text CHECK (expected_username ~ '^[a-z0-9][a-z0-9_.-]{0,63}$'),
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    claimant_id uuid REFERENCES users(id),
    revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS capsules_owner_drafts_idx ON capsules (owner_id, id) WHERE sealed_at IS NULL;
CREATE INDEX IF NOT EXISTS capsules_owner_sent_idx ON capsules (owner_id, sealed_at DESC, id) WHERE sealed_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS capsule_draft_discards (
    capsule_id uuid NOT NULL,
    owner_id uuid NOT NULL REFERENCES users(id),
    PRIMARY KEY (capsule_id, owner_id)
);

-- Existing discards receive the same grace period at migration. A NULL
-- deadline means cleanup finished, but the owner-specific tombstone remains.
ALTER TABLE capsule_draft_discards ADD COLUMN IF NOT EXISTS purge_after timestamptz
    DEFAULT (statement_timestamp() + interval '24 hours');
CREATE INDEX IF NOT EXISTS draft_cleanup_due_idx ON capsule_draft_discards(purge_after)
    WHERE purge_after IS NOT NULL;

CREATE INDEX IF NOT EXISTS inbox_page_idx ON capsules(recipient_id,unlock_at,id)
    WHERE visibility='private' AND sealed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS invitation_page_idx ON capsule_invitations(created_at DESC,capsule_id);

CREATE TABLE IF NOT EXISTS media (
    id uuid PRIMARY KEY,
    capsule_id uuid NOT NULL REFERENCES capsules(id),
    kind text NOT NULL CHECK (kind IN ('photo', 'audio')),
    object_key text NOT NULL UNIQUE,
    version_id text,
    UNIQUE (capsule_id, kind)
);
CREATE TABLE IF NOT EXISTS unlocks (
    capsule_id uuid NOT NULL REFERENCES capsules(id),
    user_id uuid NOT NULL REFERENCES users(id),
    unlocked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (capsule_id, user_id)
);
CREATE TABLE IF NOT EXISTS passport (
    capsule_id uuid NOT NULL,
    user_id uuid NOT NULL,
    unlocked_at timestamptz NOT NULL,
    PRIMARY KEY (capsule_id, user_id),
    FOREIGN KEY (capsule_id, user_id) REFERENCES unlocks(capsule_id, user_id)
);
CREATE INDEX IF NOT EXISTS passport_user_idx ON passport (user_id, unlocked_at DESC, capsule_id);
CREATE TABLE IF NOT EXISTS outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL,
    capsule_id uuid NOT NULL REFERENCES capsules(id),
    user_id uuid REFERENCES users(id),
    occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    published_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_pending_idx ON outbox (occurred_at, id) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS notification_devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE,
    new_capsules boolean NOT NULL,
    due_capsules boolean NOT NULL,
    registered_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS notification_devices_user_idx ON notification_devices (user_id);

CREATE TABLE IF NOT EXISTS notification_deliveries (
    event_id uuid NOT NULL,
    device_id uuid NOT NULL REFERENCES notification_devices(id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    capsule_id uuid NOT NULL REFERENCES capsules(id) ON DELETE CASCADE,
    kind text NOT NULL,
    ticket text,
    available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    expires_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    finished_at timestamptz,
    PRIMARY KEY(event_id, device_id)
);
CREATE INDEX IF NOT EXISTS notification_deliveries_pending_idx ON notification_deliveries (available_at)
    WHERE finished_at IS NULL;

CREATE TABLE IF NOT EXISTS meetups (
    id uuid PRIMARY KEY,
    creator_id uuid NOT NULL REFERENCES users(id),
    invitee_id uuid NOT NULL REFERENCES users(id),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    accepted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (creator_id <> invitee_id),
    CHECK (starts_at < ends_at),
    CHECK (accepted_at < ends_at)
);
CREATE INDEX IF NOT EXISTS meetups_creator_idx ON meetups (creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS meetups_invitee_idx ON meetups (invitee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS meetup_notes (
    meetup_id uuid NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id),
    center geography(Point, 4326) NOT NULL,
    radius_m integer NOT NULL CHECK (radius_m BETWEEN 20 AND 500),
    message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
    visited_at timestamptz,
    PRIMARY KEY (meetup_id, user_id)
);

ALTER TABLE capsules ADD COLUMN IF NOT EXISTS removed_at timestamptz;

CREATE TABLE IF NOT EXISTS sender_blocks (
    recipient_id uuid REFERENCES users(id) ON DELETE CASCADE,
    sender_id uuid REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (recipient_id, sender_id),
    CHECK (recipient_id <> sender_id)
);

-- Old blocks carry no proof of a disclosed identity or an original timestamp.
ALTER TABLE sender_blocks ADD COLUMN IF NOT EXISTS block_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sender_blocks ADD COLUMN IF NOT EXISTS disclose_name boolean NOT NULL DEFAULT false;
ALTER TABLE sender_blocks ADD COLUMN IF NOT EXISTS blocked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS sender_blocks_record_idx ON sender_blocks(block_id);

CREATE TABLE IF NOT EXISTS capsule_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capsule_id uuid NOT NULL REFERENCES capsules(id) ON DELETE CASCADE,
    reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason text NOT NULL CHECK (reason IN ('spam','abuse','other')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    decision text CHECK (decision IN ('remove','dismiss')),
    resolved_at timestamptz,
    operator_id uuid REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE (capsule_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS reports_pending_idx ON capsule_reports(created_at,id) WHERE decision IS NULL;

CREATE TABLE IF NOT EXISTS invitation_attempts (
    sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issued_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS invitation_attempts_idx ON invitation_attempts(sender_id,issued_at);

CREATE OR REPLACE FUNCTION can_contact(sender uuid, recipient uuid) RETURNS boolean
LANGUAGE SQL STABLE AS $$
    SELECT NOT EXISTS (SELECT FROM sender_blocks WHERE sender_id=sender AND recipient_id=recipient)
$$;

CREATE OR REPLACE FUNCTION visible_capsules(viewer uuid) RETURNS SETOF capsules
LANGUAGE SQL STABLE AS $$
    SELECT c.* FROM capsules c
    WHERE c.sealed_at IS NOT NULL AND c.removed_at IS NULL
      AND (c.visibility='public' OR c.recipient_id=viewer)
      AND can_contact(c.owner_id,viewer)
$$;

-- No FK back to users. Both queues must survive deletion and worker restarts.
CREATE TABLE IF NOT EXISTS deleted_accounts (
    fingerprint bytea PRIMARY KEY,
    subject text,
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    completed_at timestamptz
);
ALTER TABLE deleted_accounts ADD COLUMN IF NOT EXISTS receipt_hash bytea;
CREATE UNIQUE INDEX IF NOT EXISTS deletion_receipts_idx ON deleted_accounts(receipt_hash) WHERE receipt_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS media_erasure (
    object_key text PRIMARY KEY,
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    retry_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS meetup_recordings (
    meetup_id uuid NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id),
    object_key text NOT NULL UNIQUE,
    version_id text,
    PRIMARY KEY (meetup_id, user_id)
);

-- A dropped upload, an expired exchange and a deleted account all use the
-- same durable erasure queue, including the delayed sweep for upload retries.
CREATE OR REPLACE FUNCTION erase_meetup_recording() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO media_erasure(object_key) VALUES (OLD.object_key) ON CONFLICT DO NOTHING;
    RETURN OLD;
END $$;
CREATE OR REPLACE TRIGGER meetup_recording_erasure AFTER DELETE ON meetup_recordings
    FOR EACH ROW EXECUTE FUNCTION erase_meetup_recording();

CREATE TABLE IF NOT EXISTS journeys (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('group','trail','venue')),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    unlock_at timestamptz NOT NULL,
    steps smallint NOT NULL CHECK (steps BETWEEN 1 AND 3),
    request_hash bytea NOT NULL CHECK (octet_length(request_hash)=32),
    code_hash bytea UNIQUE CHECK (octet_length(code_hash)=32),
    expires_at timestamptz,
    revoked_at timestamptz,
    removed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((kind='venue')=(code_hash IS NOT NULL) AND (kind='venue')=(expires_at IS NOT NULL)),
    CHECK ((kind='trail')=(steps>1))
);
CREATE INDEX IF NOT EXISTS journeys_owner_idx ON journeys(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS journey_page_idx ON journeys(owner_id,created_at DESC,id) WHERE removed_at IS NULL;
CREATE TABLE IF NOT EXISTS journey_stops (
    journey_id uuid NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
    position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
    center geography(Point,4326) NOT NULL,
    radius_m integer NOT NULL CHECK (radius_m BETWEEN 20 AND 500),
    message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1500),
    PRIMARY KEY (journey_id, position)
);
CREATE TABLE IF NOT EXISTS journey_entries (
    journey_id uuid NOT NULL,
    recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    position smallint NOT NULL,
    capsule_id uuid NOT NULL UNIQUE REFERENCES capsules(id) ON DELETE CASCADE,
    found_at timestamptz,
    PRIMARY KEY (journey_id, recipient_id, position),
    FOREIGN KEY (journey_id, position) REFERENCES journey_stops(journey_id, position) ON DELETE CASCADE
);

-- Profile data is opt-in for friends. The stable login handle never changes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name text CHECK (char_length(display_name) BETWEEN 1 AND 60);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar text NOT NULL DEFAULT 'leaf'
    CHECK (avatar IN ('leaf','sun','moon','star','heart','wave'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_visibility text NOT NULL DEFAULT 'private'
    CHECK (profile_visibility IN ('friends','private'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_requests boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS restricted boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS restricted_users_idx ON users(username) WHERE restricted;

CREATE TABLE IF NOT EXISTS user_restriction_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    target_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    moderator_id uuid REFERENCES users(id) ON DELETE SET NULL,
    restricted boolean NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS friendships (
    requester uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    accepted boolean NOT NULL DEFAULT false,
    CHECK (requester<>recipient),
    PRIMARY KEY(requester,recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendship_pair_idx
    ON friendships(least(requester,recipient),greatest(requester,recipient));
CREATE INDEX IF NOT EXISTS friend_recipient_idx ON friendships(recipient);

CREATE TABLE IF NOT EXISTS notice_reads (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    capsule_id uuid NOT NULL REFERENCES capsules(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('new','due')),
    PRIMARY KEY(user_id,capsule_id,kind)
);
-- Derive the private history from the same visibility and schedule as delivery.
-- It remains available without a push token or a running worker.
CREATE OR REPLACE FUNCTION capsule_notices(viewer uuid)
RETURNS TABLE(capsule_id uuid, title text, kind text, occurred_at timestamptz)
LANGUAGE SQL STABLE AS $$
    SELECT c.id,c.title,n.kind,n.occurred_at
    FROM visible_capsules(viewer) c
    CROSS JOIN LATERAL (VALUES ('new',c.sealed_at),('due',c.unlock_at)) n(kind,occurred_at)
    WHERE c.recipient_id=viewer AND c.visibility='private'
      AND ((n.kind='new' AND c.owner_id<>viewer)
        OR (n.kind='due' AND c.unlock_at>c.sealed_at AND c.unlock_at<=clock_timestamp()))
$$;

CREATE TABLE IF NOT EXISTS capsule_feedback (
    capsule_id uuid NOT NULL,
    user_id uuid NOT NULL,
    reaction text NOT NULL CHECK (reaction IN ('heart','smile','wow','thanks')),
    message text NOT NULL CHECK (char_length(message)<=500),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY(capsule_id,user_id),
    FOREIGN KEY (capsule_id,user_id) REFERENCES unlocks(capsule_id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS feedback_user_idx ON capsule_feedback(user_id);

-- A venue owner can see aggregate counts only, even after a visitor unlocks.
CREATE OR REPLACE FUNCTION venue_capsule(box_id uuid) RETURNS boolean
LANGUAGE SQL STABLE AS $$
    SELECT EXISTS(SELECT FROM journey_entries e JOIN journeys j ON j.id=e.journey_id
        WHERE e.capsule_id=box_id AND j.kind='venue')
$$;
