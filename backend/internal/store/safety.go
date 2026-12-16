package store

import (
	"context"
	"errors"
	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) ReportCapsule(ctx context.Context, user, id, reason string) error {
	var report string
	err := p.DB.QueryRow(ctx, `INSERT INTO capsule_reports(capsule_id,reporter_id,reason)
 SELECT id,$1::uuid,$3 FROM visible_capsules($1) WHERE id=$2::uuid AND owner_id<>$1
 ON CONFLICT(capsule_id,reporter_id) DO UPDATE SET reason=capsule_reports.reason
 RETURNING id::text`, user, id, reason).Scan(&report)
	return translate(err)
}

func (p Postgres) BlockSender(ctx context.Context, user, id string) error {
	var sender string
	err := p.DB.QueryRow(ctx, `INSERT INTO sender_blocks(recipient_id,sender_id)
 SELECT $1::uuid,owner_id FROM capsules WHERE id=$2::uuid AND owner_id<>$1
 AND sealed_at IS NOT NULL AND removed_at IS NULL AND (recipient_id=$1 OR visibility='public')
 ON CONFLICT(recipient_id,sender_id) DO UPDATE SET sender_id=excluded.sender_id
 RETURNING sender_id::text`, user, id).Scan(&sender)
	return translate(err)
}

func (p Postgres) Reports(ctx context.Context) ([]capsule.Report, error) {
	rows, err := p.DB.Query(ctx, `SELECT id::text,capsule_id::text,reason,created_at FROM capsule_reports
 WHERE decision IS NULL ORDER BY created_at,id LIMIT 100`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []capsule.Report{}
	for rows.Next() {
		var r capsule.Report
		if err := rows.Scan(&r.ID, &r.CapsuleID, &r.Reason, &r.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, r)
	}
	return result, rows.Err()
}

func (p Postgres) ResolveReport(ctx context.Context, user, id, decision string) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var box, previous string
	err = tx.QueryRow(ctx, `SELECT capsule_id::text,coalesce(decision,'') FROM capsule_reports WHERE id=$1::uuid FOR UPDATE`, id).Scan(&box, &previous)
	if err != nil {
		return translate(err)
	}
	if previous == decision {
		return nil
	}
	if previous != "" {
		return capsule.ErrConflict
	}
	if decision == "remove" {
		if err = removeJourney(ctx, tx, box); err != nil {
			return err
		}
		if _, err = tx.Exec(ctx, `UPDATE capsules SET removed_at=coalesce(removed_at,clock_timestamp()) WHERE id=$1::uuid`, box); err != nil {
			return err
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE capsule_reports SET decision=$2,operator_id=$3::uuid,resolved_at=clock_timestamp() WHERE id=$1::uuid`, id, decision, user); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func checkContact(ctx context.Context, tx pgx.Tx, sender, recipient string) error {
	var allowed bool
	if err := tx.QueryRow(ctx, `SELECT can_contact($1::uuid,$2::uuid)`, sender, recipient).Scan(&allowed); err != nil {
		return err
	}
	if !allowed {
		return capsule.ErrMissing
	}
	return nil
}

// Charge only successful issue/rotation transactions. Serialize competing
// requests by sender, without locking unrelated accounts.
func chargeInvite(ctx context.Context, tx pgx.Tx, sender, expected string) error {
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,92710))", sender); err != nil {
		return err
	}
	if expected != "" {
		var allowed bool
		err := tx.QueryRow(ctx, `SELECT can_contact($1::uuid,(SELECT id FROM users WHERE username=$2))`, sender, expected).Scan(&allowed)
		if err != nil {
			return err
		}
		if !allowed {
			return capsule.ErrMissing
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM invitation_attempts WHERE sender_id=$1::uuid AND issued_at<=clock_timestamp()-interval '1 minute'`, sender); err != nil {
		return err
	}
	var count int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM invitation_attempts WHERE sender_id=$1::uuid`, sender).Scan(&count); err != nil {
		return err
	}
	if count >= capsule.InvitationsPerMinute {
		return capsule.ErrRateLimited
	}
	_, err := tx.Exec(ctx, `INSERT INTO invitation_attempts(sender_id) VALUES($1::uuid)`, sender)
	return err
}

func (p Postgres) DeletionConfirmed(ctx context.Context, hash [32]byte) (bool, error) {
	var confirmed bool
	err := p.DB.QueryRow(ctx, "SELECT EXISTS (SELECT FROM deleted_accounts WHERE receipt_hash=$1)", hash[:]).Scan(&confirmed)
	return confirmed, err
}

// RequestDeletion locks the account and affected capsules before scheduling
// exact media keys. Cascades handle notes, devices, reports and blocks.
func (p Postgres) RequestDeletion(ctx context.Context, user string, receiptHash []byte) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var issuer, subject, username string
	err = tx.QueryRow(ctx, `SELECT issuer,subject,username FROM users WHERE id=$1::uuid FOR UPDATE`, user).Scan(&issuer, &subject, &username)
	if err != nil {
		return translate(err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO deleted_accounts(fingerprint,subject,receipt_hash) VALUES(sha256(convert_to($1::text || chr(31) || $2::text,'UTF8')),$2,$3)`, issuer, subject, receiptHash); err != nil {
		return translate(err)
	}
	if _, err = tx.Exec(ctx, `UPDATE capsule_invitations SET claimant_id=NULL, expected_username=NULL,revoked_at=clock_timestamp()
 WHERE claimant_id=$1::uuid OR expected_username=$2`, user, username); err != nil {
		return err
	}
	for _, stmt := range []string{
		`SELECT id FROM capsules WHERE owner_id=$1::uuid OR recipient_id=$1 ORDER BY id FOR UPDATE`,
		`DELETE FROM meetups WHERE creator_id=$1::uuid OR invitee_id=$1`,
		`DELETE FROM capsule_draft_discards WHERE owner_id=$1::uuid`,
		`DELETE FROM passport WHERE user_id=$1::uuid OR capsule_id IN (SELECT id FROM capsules WHERE owner_id=$1 OR recipient_id=$1)`,
		`DELETE FROM unlocks WHERE user_id=$1::uuid OR capsule_id IN (SELECT id FROM capsules WHERE owner_id=$1 OR recipient_id=$1)`,
		`DELETE FROM outbox WHERE user_id=$1::uuid OR capsule_id IN (SELECT id FROM capsules WHERE owner_id=$1 OR recipient_id=$1)`,
		`DELETE FROM capsule_invitations WHERE capsule_id IN (SELECT id FROM capsules WHERE owner_id=$1::uuid OR recipient_id=$1)`,
		`WITH files AS (DELETE FROM media WHERE capsule_id IN (SELECT id FROM capsules WHERE owner_id=$1::uuid OR recipient_id=$1) RETURNING object_key)
 INSERT INTO media_erasure(object_key) SELECT object_key FROM files`,
		`DELETE FROM capsules WHERE owner_id=$1::uuid OR recipient_id=$1`,
		`DELETE FROM users WHERE id=$1::uuid`,
	} {
		if _, err = tx.Exec(ctx, stmt, user); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// The last visitor locks the same parent. The candidate query can still
// see an earlier snapshot if that visitor commits just before we lock it.
// Make the deletion decision in a fresh READ COMMITTED statement.
func (p Postgres) expireRecordings(ctx context.Context) error {
	tx, err := p.DB.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	rows, err := tx.Query(ctx, `SELECT m.id::text FROM meetups m
        WHERE m.ends_at<=statement_timestamp()
          AND EXISTS (SELECT FROM meetup_recordings a WHERE a.meetup_id=m.id)
          AND (SELECT count(*) FROM meetup_notes n WHERE n.meetup_id=m.id AND n.visited_at IS NOT NULL)<2
        ORDER BY m.ends_at,m.id LIMIT 20 FOR UPDATE OF m SKIP LOCKED`)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(ids) == 0 {
		return nil
	}
	_, err = tx.Exec(ctx, `DELETE FROM meetup_recordings a
        WHERE a.meetup_id=ANY($1::uuid[])
          AND (SELECT count(*) FROM meetup_notes n WHERE n.meetup_id=a.meetup_id AND n.visited_at IS NOT NULL)<2`, ids)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// EraseOne repeats cleanup after upload tickets expire to catch late uploads.
// Delay a failed key so it cannot indefinitely starve the rest of the queue.
func (p Postgres) EraseOne(ctx context.Context, remove func(context.Context, string) error) (bool, error) {
	if err := p.purgeDiscards(ctx); err != nil {
		return false, err
	}
	if err := p.expireRecordings(ctx); err != nil {
		return false, err
	}
	var key string
	var final bool
	err := p.DB.QueryRow(ctx, `UPDATE media_erasure SET retry_at=clock_timestamp()+interval '1 minute'
 WHERE object_key=(SELECT object_key FROM media_erasure WHERE retry_at<=clock_timestamp()
 ORDER BY retry_at LIMIT 1 FOR UPDATE SKIP LOCKED)
 RETURNING object_key,requested_at < clock_timestamp()-interval '10 minutes'`).Scan(&key, &final)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err = remove(ctx, key); err != nil {
		return true, err
	}
	if final {
		_, err = p.DB.Exec(ctx, "DELETE FROM media_erasure WHERE object_key=$1", key)
	} else {
		_, err = p.DB.Exec(ctx, `UPDATE media_erasure SET retry_at=requested_at+interval '10 minutes' WHERE object_key=$1`, key)
	}
	return true, err
}
