package store

import (
	"context"
	"errors"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) Profile(ctx context.Context, user string) (profile capsule.Profile, err error) {
	err = p.DB.QueryRow(ctx, `SELECT id::text,username,coalesce(display_name,left(username,60)),avatar,profile_visibility,allow_requests,restricted FROM users WHERE id=$1::uuid`, user).
		Scan(&profile.ID, &profile.Username, &profile.DisplayName, &profile.Avatar, &profile.ProfileVisibility, &profile.AllowRequests, &profile.Restricted)
	return profile, translate(err)
}

func (p Postgres) SaveProfile(ctx context.Context, user string, profile capsule.ProfileInput) error {
	var id string
	err := p.DB.QueryRow(ctx, `UPDATE users SET display_name=$2,avatar=$3,profile_visibility=$4,allow_requests=$5 WHERE id=$1::uuid RETURNING id::text`, user, profile.DisplayName, profile.Avatar, profile.ProfileVisibility, profile.AllowRequests).Scan(&id)
	return translate(err)
}

func (p Postgres) Blocks(ctx context.Context, user string) ([]capsule.Block, error) {
	rows, err := p.DB.Query(ctx, `SELECT b.block_id::text,CASE WHEN b.disclose_name THEN u.username ELSE '' END,b.blocked_at
 FROM sender_blocks b JOIN users u ON u.id=b.sender_id
 WHERE b.recipient_id=$1::uuid ORDER BY b.blocked_at DESC NULLS LAST,b.block_id`, user)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (u capsule.Block, err error) {
		err = r.Scan(&u.ID, &u.Username, &u.BlockedAt)
		return
	})
}

func (p Postgres) Unblock(ctx context.Context, user, blockID string) error {
	_, err := p.DB.Exec(ctx, `DELETE FROM sender_blocks WHERE recipient_id=$1::uuid AND block_id=$2::uuid`, user, blockID)
	return err
}

// Serialize both directions. No operation may recreate a friendship while
// the other transaction is committing a block for this pair.
func lockPair(ctx context.Context, tx pgx.Tx, a, b string) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended(least($1::text,$2::text)||greatest($1::text,$2::text),92711))`, a, b)
	return err
}

const pairCondition = "(requester=$1::uuid AND recipient=$2::uuid OR requester=$2::uuid AND recipient=$1::uuid)"

func blockContact(ctx context.Context, tx pgx.Tx, user, target string, discloseName bool) error {
	if _, err := tx.Exec(ctx, "DELETE FROM friendships WHERE "+pairCondition, user, target); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `INSERT INTO sender_blocks(recipient_id,sender_id,disclose_name,blocked_at)
 VALUES($1::uuid,$2::uuid,$3,clock_timestamp()) ON CONFLICT DO NOTHING`, user, target, discloseName)
	return translate(err)
}

func (p Postgres) BlockSender(ctx context.Context, user, id string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var sender string
	var opened bool
	err = tx.QueryRow(ctx, `SELECT owner_id::text,EXISTS(SELECT FROM unlocks WHERE capsule_id=$2 AND user_id=$1)
 FROM capsules WHERE id=$2::uuid AND owner_id<>$1::uuid
 AND sealed_at IS NOT NULL AND removed_at IS NULL AND (recipient_id=$1 OR visibility='public')`, user, id).Scan(&sender, &opened)
	if err != nil {
		return translate(err)
	}
	if err = lockPair(ctx, tx, user, sender); err != nil {
		return err
	}
	if err = blockContact(ctx, tx, user, sender, opened); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p Postgres) Friends(ctx context.Context, user string) ([]capsule.Friend, error) {
	rows, err := p.DB.Query(ctx, `SELECT u.id::text,u.username,
 CASE WHEN f.accepted THEN 'friends' WHEN f.recipient=$1 THEN 'incoming' ELSE 'outgoing' END,
 CASE WHEN f.accepted AND u.profile_visibility='friends' THEN coalesce(u.display_name,left(u.username,60)) ELSE '' END,
 CASE WHEN f.accepted AND u.profile_visibility='friends' THEN u.avatar ELSE '' END
 FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester=$1::uuid THEN f.recipient ELSE f.requester END
 WHERE (f.requester=$1 OR f.recipient=$1) AND can_contact($1,u.id) AND can_contact(u.id,$1)
 ORDER BY f.accepted,u.username`, user)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (f capsule.Friend, err error) {
		err = r.Scan(&f.ID, &f.Username, &f.Status, &f.DisplayName, &f.Avatar)
		return
	})
}

func (p Postgres) RequestFriend(ctx context.Context, user, username string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var target string
	if err = tx.QueryRow(ctx, "SELECT id::text FROM users WHERE username=$1", username).Scan(&target); err != nil {
		return translate(err)
	}
	if user == target {
		return capsule.ErrInvalid
	}
	if err = lockPair(ctx, tx, user, target); err != nil {
		return err
	}
	var requester string
	var accepted bool
	err = tx.QueryRow(ctx, "SELECT requester::text,accepted FROM friendships WHERE "+pairCondition, user, target).Scan(&requester, &accepted)
	if err == nil {
		if accepted || requester == user {
			return nil
		}
		return capsule.ErrConflict
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	// Use the existing per-sender invitation limit. Replays above are free.
	if err = chargeInvite(ctx, tx, user, username); err != nil {
		return err
	}
	result, err := tx.Exec(ctx, `INSERT INTO friendships(requester,recipient)
 SELECT $1::uuid,id FROM users WHERE id=$2::uuid AND allow_requests AND can_contact(id,$1) AND can_contact($1,id)`, user, target)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrMissing
	}
	return tx.Commit(ctx)
}

func (p Postgres) FriendAction(ctx context.Context, user, target, action string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = lockPair(ctx, tx, user, target); err != nil {
		return err
	}
	var requester string
	var accepted bool
	err = tx.QueryRow(ctx, "SELECT requester::text,accepted FROM friendships WHERE "+pairCondition+" FOR UPDATE", user, target).Scan(&requester, &accepted)
	if err != nil {
		return translate(err)
	}
	switch action {
	case "block":
		err = blockContact(ctx, tx, user, target, true)
	case "accept":
		if requester == user {
			return capsule.ErrMissing
		}
		_, err = tx.Exec(ctx, "UPDATE friendships SET accepted=true WHERE requester=$2::uuid AND recipient=$1::uuid", user, target)
	case "decline", "cancel", "remove":
		if (action == "remove") != accepted || (action == "decline" && requester == user) || (action == "cancel" && requester != user) {
			return capsule.ErrMissing
		}
		_, err = tx.Exec(ctx, "DELETE FROM friendships WHERE "+pairCondition, user, target)
	default:
		return capsule.ErrInvalid
	}
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p Postgres) OperatorUsers(ctx context.Context, username string) ([]capsule.OperatorUser, error) {
	rows, err := p.DB.Query(ctx, `SELECT id::text,username,restricted FROM users WHERE username=$1 OR ($1='' AND restricted) ORDER BY username LIMIT 100`, username)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (u capsule.OperatorUser, err error) {
		err = r.Scan(&u.ID, &u.Username, &u.Restricted)
		return
	})
}

func (p Postgres) RestrictUser(ctx context.Context, moderator, target string, restricted bool) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var current bool
	if err = tx.QueryRow(ctx, "SELECT restricted FROM users WHERE id=$1::uuid FOR UPDATE", target).Scan(&current); err != nil {
		return translate(err)
	}
	if current == restricted {
		return nil
	}
	if _, err = tx.Exec(ctx, "UPDATE users SET restricted=$2 WHERE id=$1::uuid", target, restricted); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO user_restriction_log(target_id,moderator_id,restricted) VALUES($1::uuid,$2::uuid,$3)`, target, moderator, restricted); err != nil {
		return translate(err)
	}
	return tx.Commit(ctx)
}
