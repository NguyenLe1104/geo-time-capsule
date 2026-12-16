package store

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Clean only discarded, unsealed drafts. Keep the owner/ID tombstone so a
// delayed save cannot recreate the draft. Every step rolls back on failure.
func (p Postgres) purgeDiscards(ctx context.Context) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Discard may win the race with the first save, leaving no capsule at all.
	// Account deletion can lock both outgoing capsules and invitations from
	// other owners before their tombstones. Skip either busy row and keep its
	// deadline. A missing capsule, unlike a locked one, needs no later sweep.
	rows, err := tx.Query(ctx, `
		WITH due AS (
			SELECT capsule_id,owner_id FROM capsule_draft_discards
			WHERE purge_after<=statement_timestamp()
			ORDER BY purge_after LIMIT 25 FOR UPDATE SKIP LOCKED
		), boxes AS (
			SELECT c.id,c.owner_id FROM due d JOIN capsules c
				ON c.id=d.capsule_id AND c.owner_id=d.owner_id
			WHERE c.sealed_at IS NULL FOR UPDATE OF c SKIP LOCKED
		), locked AS (
			SELECT b.id,b.owner_id FROM boxes b
			WHERE NOT EXISTS (SELECT FROM capsule_invitations i WHERE i.capsule_id=b.id)
			   OR EXISTS (SELECT FROM capsule_invitations i WHERE i.capsule_id=b.id FOR UPDATE SKIP LOCKED)
		), finished AS (
			UPDATE capsule_draft_discards d SET purge_after=NULL
			FROM due WHERE (d.capsule_id,d.owner_id)=(due.capsule_id,due.owner_id)
			AND (
				EXISTS (SELECT FROM locked l WHERE l.id=d.capsule_id AND l.owner_id=d.owner_id)
				OR NOT EXISTS (SELECT FROM capsules c WHERE c.id=d.capsule_id AND c.owner_id=d.owner_id)
			)
		)
		SELECT id::text FROM locked`)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(ids) > 0 {
		for _, query := range []string{
			`DELETE FROM capsule_invitations WHERE capsule_id=ANY($1::uuid[])`,
			`WITH files AS (DELETE FROM media WHERE capsule_id=ANY($1::uuid[]) RETURNING object_key)
			 INSERT INTO media_erasure(object_key) SELECT object_key FROM files ON CONFLICT DO NOTHING`,
			`DELETE FROM capsules WHERE id=ANY($1::uuid[]) AND sealed_at IS NULL`,
		} {
			if _, err := tx.Exec(ctx, query, ids); err != nil {
				return err
			}
		}
	}
	return tx.Commit(ctx)
}
