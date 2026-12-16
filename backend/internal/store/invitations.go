package store

import (
	"bytes"
	"context"
	"errors"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) CreateInvitation(ctx context.Context, owner string, draft capsule.Draft, hash [32]byte, expected string, ttl time.Duration) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = saveDraft(ctx, tx, owner, draft); err != nil {
		return err
	}
	sealed, err := lockDraft(ctx, tx, owner, draft.ID)
	if err != nil {
		return err
	}
	if sealed {
		return capsule.ErrConflict
	}
	var exists bool
	if err = tx.QueryRow(ctx, "SELECT EXISTS(SELECT FROM capsule_invitations WHERE capsule_id=$1::uuid)", draft.ID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		if err = chargeInvite(ctx, tx, owner, expected); err != nil {
			return err
		}
	}
	if err = reserveCode(ctx, tx, hash[:], false); err != nil {
		return err
	}
	var id string
	err = tx.QueryRow(ctx, `
		INSERT INTO capsule_invitations(capsule_id,code_hash,expected_username,expires_at)
		VALUES($1::uuid,$2,NULLIF($3,''),clock_timestamp()+$4*interval '1 second')
		ON CONFLICT(capsule_id) DO UPDATE SET capsule_id=excluded.capsule_id
		WHERE capsule_invitations.code_hash=excluded.code_hash
			AND capsule_invitations.expected_username IS NOT DISTINCT FROM excluded.expected_username
		RETURNING capsule_id::text`, draft.ID, hash[:], expected, ttl.Seconds()).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return capsule.ErrConflict
	}
	if err != nil {
		return translate(err)
	}
	return tx.Commit(ctx)
}

func (p Postgres) Invitations(ctx context.Context, owner string, page *capsule.ListPage) ([]capsule.Invitation, error) {
	rows, err := p.DB.Query(ctx, `
		SELECT c.id::text,c.title,i.expires_at,c.unlock_at,ST_Y(c.center::geometry),ST_X(c.center::geometry),
			c.radius_m,c.discovery_mode,coalesce(i.expected_username,''),
			coalesce(u.id::text,''),coalesce(u.username,''),i.revoked_at IS NOT NULL,statement_timestamp(),i.created_at
		FROM capsule_invitations i JOIN capsules c ON c.id=i.capsule_id
		LEFT JOIN users u ON u.id=i.claimant_id
		WHERE c.owner_id=$1::uuid AND c.sealed_at IS NULL
			AND NOT EXISTS (SELECT 1 FROM capsule_draft_discards d WHERE d.capsule_id=c.id AND d.owner_id=c.owner_id)
		    AND ($2::timestamptz IS NULL OR i.created_at<$2 OR (i.created_at=$2 AND i.capsule_id>$3::uuid))
		ORDER BY i.created_at DESC,i.capsule_id LIMIT $4::int`, listArgs(owner, page)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []capsule.Invitation
	for rows.Next() {
		var item capsule.Invitation
		var claimant capsule.User
		var revoked bool
		var now time.Time
		if err := rows.Scan(&item.CapsuleID, &item.Title, &item.ExpiresAt, &item.UnlockAt, &item.Center.Latitude, &item.Center.Longitude,
			&item.RadiusM, &item.DiscoveryMode, &item.ExpectedUsername,
			&claimant.ID, &claimant.Username, &revoked, &now, &item.CreatedAt); err != nil {
			return nil, err
		}
		item.Status = capsule.InvitationStatus(now, item.ExpiresAt, claimant.ID != "", revoked)
		if item.Status == capsule.InviteClaimed {
			item.Claimant = &claimant
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p Postgres) ClaimInvitation(ctx context.Context, user capsule.User, hash [32]byte) (capsule.InviteReceipt, error) {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return capsule.InviteReceipt{}, err
	}
	defer tx.Rollback(ctx)

	var id, owner string
	var sealed bool
	// All invitation mutations lock the capsule first, including publishing.
	err = tx.QueryRow(ctx, `
		SELECT c.id::text,c.owner_id::text,c.sealed_at IS NOT NULL
		FROM capsules c JOIN capsule_invitations i ON i.capsule_id=c.id
		WHERE i.code_hash=$1 FOR UPDATE OF c`, hash[:]).Scan(&id, &owner, &sealed)
	if errors.Is(err, pgx.ErrNoRows) {
		return claimVenue(ctx, tx, user.ID, hash)
	}
	if err != nil {
		return capsule.InviteReceipt{}, translate(err)
	}
	if err = checkContact(ctx, tx, owner, user.ID); err != nil {
		return capsule.InviteReceipt{}, err
	}
	discarded, err := draftDiscarded(ctx, tx, owner, id)
	if err != nil {
		return capsule.InviteReceipt{}, err
	}
	if discarded {
		return capsule.InviteReceipt{}, capsule.ErrMissing
	}
	var expected, claimant string
	var expiresAt, now time.Time
	var revoked bool
	err = tx.QueryRow(ctx, `
		SELECT coalesce(expected_username,''),coalesce(claimant_id::text,''),expires_at,
			revoked_at IS NOT NULL,clock_timestamp()
		FROM capsule_invitations WHERE capsule_id=$1::uuid AND code_hash=$2`, id, hash[:]).
		Scan(&expected, &claimant, &expiresAt, &revoked, &now)
	if err != nil {
		return capsule.InviteReceipt{}, translate(err)
	}
	if owner == user.ID || (sealed && claimant == "") ||
		(expected != "" && expected != user.Username) || (claimant != "" && claimant != user.ID) {
		return capsule.InviteReceipt{}, capsule.ErrMissing
	}
	switch capsule.InvitationStatus(now, expiresAt, claimant != "", revoked) {
	case capsule.InviteClaimed:
		return capsule.InviteReceipt{Published: sealed}, nil
	case capsule.InviteExpired:
		return capsule.InviteReceipt{}, capsule.ErrInviteExpired
	case capsule.InviteRevoked:
		return capsule.InviteReceipt{}, capsule.ErrInviteRevoked
	}
	if _, err := tx.Exec(ctx, "UPDATE capsule_invitations SET claimant_id=$2::uuid WHERE capsule_id=$1::uuid", id, user.ID); err != nil {
		return capsule.InviteReceipt{}, translate(err)
	}
	return capsule.InviteReceipt{}, tx.Commit(ctx)
}

func (p Postgres) RevokeInvitation(ctx context.Context, owner, id string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	sealed, err := lockDraft(ctx, tx, owner, id)
	if err != nil {
		return err
	}
	if sealed {
		return capsule.ErrConflict
	}
	result, err := tx.Exec(ctx, `
		UPDATE capsule_invitations SET revoked_at=coalesce(revoked_at,clock_timestamp()) WHERE capsule_id=$1::uuid`, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrMissing
	}
	return tx.Commit(ctx)
}

func (p Postgres) RenewInvitation(ctx context.Context, owner, id string, hash [32]byte, ttl time.Duration) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	sealed, err := lockDraft(ctx, tx, owner, id)
	if err != nil {
		return err
	}
	if sealed {
		return capsule.ErrConflict
	}
	var current []byte
	var expected string
	var claimed, revoked bool
	err = tx.QueryRow(ctx, `
		SELECT code_hash,claimant_id IS NOT NULL,revoked_at IS NOT NULL,coalesce(expected_username,'')
		FROM capsule_invitations WHERE capsule_id=$1::uuid`, id).Scan(&current, &claimed, &revoked, &expected)
	if err != nil {
		return translate(err)
	}
	if bytes.Equal(current, hash[:]) {
		if revoked {
			return capsule.ErrConflict
		}
		return nil
	}
	if claimed && !revoked {
		return capsule.ErrConflict
	}
	if err = chargeInvite(ctx, tx, owner, expected); err != nil {
		return err
	}
	if err = reserveCode(ctx, tx, hash[:], false); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
		UPDATE capsule_invitations SET code_hash=$2,claimant_id=NULL,revoked_at=NULL,
			expires_at=clock_timestamp()+$3*interval '1 second' WHERE capsule_id=$1::uuid`, id, hash[:], ttl.Seconds())
	if err != nil {
		return translate(err)
	}
	return tx.Commit(ctx)
}

func checkInvitationRecipient(ctx context.Context, tx pgx.Tx, id, recipient string) (bool, error) {
	var claimant string
	var revoked bool
	err := tx.QueryRow(ctx, `
		SELECT coalesce(claimant_id::text,''),revoked_at IS NOT NULL
		FROM capsule_invitations WHERE capsule_id=$1::uuid`, id).Scan(&claimant, &revoked)
	if errors.Is(err, pgx.ErrNoRows) && recipient == "" {
		return false, nil
	}
	if err != nil {
		return false, translate(err)
	}
	if revoked || recipient == "" || recipient != claimant {
		return false, capsule.ErrInviteRecipient
	}
	return true, nil
}
