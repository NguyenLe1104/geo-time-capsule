package store

import (
	"context"
	"errors"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

// Serialize draft creation with discard, including before a capsule row exists.
func lockDraftID(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1, 48231))", id)
	return err
}

func draftDiscarded(ctx context.Context, tx pgx.Tx, owner, id string) (bool, error) {
	var discarded bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM capsule_draft_discards
		WHERE capsule_id=$1::uuid AND owner_id=$2::uuid)`, id, owner).Scan(&discarded)
	return discarded, err
}

func (p Postgres) DiscardDraft(ctx context.Context, owner, id string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := lockDraftID(ctx, tx, id); err != nil {
		return err
	}
	var foundOwner string
	var sealed bool
	err = tx.QueryRow(ctx, "SELECT owner_id::text,sealed_at IS NOT NULL FROM capsules WHERE id=$1::uuid FOR UPDATE", id).Scan(&foundOwner, &sealed)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if err == nil {
		if foundOwner != owner {
			return capsule.ErrMissing
		}
		if sealed {
			return capsule.ErrConflict
		}
	}
	if _, err = tx.Exec(ctx, `
		INSERT INTO capsule_draft_discards(capsule_id,owner_id) VALUES($1::uuid,$2::uuid)
		ON CONFLICT DO NOTHING`, id, owner); err != nil {
		return translate(err)
	}
	return tx.Commit(ctx)
}

func (p Postgres) SendState(ctx context.Context, owner, id string) (state capsule.SendState, err error) {
	err = p.DB.QueryRow(ctx, `
		SELECT c.sealed_at IS NOT NULL,i.capsule_id IS NOT NULL
		FROM capsules c LEFT JOIN capsule_invitations i ON i.capsule_id=c.id
		WHERE c.id=$1::uuid AND c.owner_id=$2::uuid
			AND NOT EXISTS (SELECT 1 FROM capsule_draft_discards d WHERE d.capsule_id=c.id AND d.owner_id=c.owner_id)`,
		id, owner).Scan(&state.Published, &state.Invited)
	return state, translate(err)
}

func (p Postgres) Sent(ctx context.Context, owner string, page *capsule.ListPage) ([]capsule.SentItem, error) {
	rows, err := p.DB.Query(ctx, `
		SELECT c.id::text,c.title,c.unlock_at,c.sealed_at,c.visibility,coalesce(u.username,''),i.capsule_id IS NOT NULL
		FROM capsules c LEFT JOIN users u ON c.recipient_id=u.id
		LEFT JOIN capsule_invitations i ON i.capsule_id=c.id
		WHERE c.owner_id=$1::uuid AND c.sealed_at IS NOT NULL
            AND NOT EXISTS(SELECT FROM journey_entries e JOIN journeys j ON j.id=e.journey_id
                WHERE e.capsule_id=c.id AND j.kind='venue')
		    AND ($2::timestamptz IS NULL OR c.sealed_at<$2 OR (c.sealed_at=$2 AND c.id>$3::uuid))
		ORDER BY c.sealed_at DESC,c.id LIMIT $4::int`, listArgs(owner, page)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []capsule.SentItem
	for rows.Next() {
		var item capsule.SentItem
		var invited bool
		if err := rows.Scan(&item.CapsuleID, &item.Title, &item.UnlockAt, &item.SealedAt, &item.Visibility, &item.Recipient, &invited); err != nil {
			return nil, err
		}
		if invited {
			item.InvitationStatus = capsule.InviteClaimed
		}
		items = append(items, item)
	}
	return items, rows.Err()
}
