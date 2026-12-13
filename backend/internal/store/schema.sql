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
