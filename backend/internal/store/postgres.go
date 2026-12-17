package store

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schema string

type Postgres struct{ DB *pgxpool.Pool }

func (p Postgres) Migrate(ctx context.Context) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(78202114)"); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, schema, pgx.QueryExecModeSimpleProtocol); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p Postgres) Ready(ctx context.Context) error {
	var ready bool
	if err := p.DB.QueryRow(ctx, "SELECT to_regclass('public.capsules') IS NOT NULL").Scan(&ready); err != nil {
		return fmt.Errorf("readiness check: %w", err)
	}
	if !ready {
		return errors.New("capsules table is not ready")
	}
	return nil
}

func translate(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return capsule.ErrMissing
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		switch pg.Code {
		case "23503", "23514":
			return capsule.ErrInvalid
		case "23505":
			return capsule.ErrConflict
		}
	}
	return err
}

func (p Postgres) Account(ctx context.Context, issuer, subject, handle string) (u capsule.User, err error) {
	var deleted bool
	err = p.DB.QueryRow(ctx, `SELECT EXISTS (SELECT FROM deleted_accounts
 WHERE fingerprint=sha256(convert_to($1::text || chr(31) || $2::text,'UTF8'))),
 coalesce(u.id::text,''),coalesce(u.username,''),coalesce(u.restricted,false) FROM (SELECT 1) seed
 LEFT JOIN users u ON u.issuer=$1 AND u.subject=$2`, issuer, subject).Scan(&deleted, &u.ID, &u.Username, &u.Restricted)
	if err != nil {
		return u, err
	}
	if deleted {
		return u, capsule.ErrAccountDeleted
	}
	if u.ID != "" {
		return u, nil
	}
	err = p.DB.QueryRow(ctx, `
		INSERT INTO users(issuer,subject,username) SELECT $1,$2,$3 WHERE NOT EXISTS
 (SELECT FROM deleted_accounts WHERE fingerprint=sha256(convert_to($1::text || chr(31) || $2::text,'UTF8')))
		ON CONFLICT(issuer,subject) DO UPDATE SET subject=excluded.subject
		RETURNING id::text,username,restricted`, issuer, subject, handle).Scan(&u.ID, &u.Username, &u.Restricted)
	return u, translate(err)
}

func (p Postgres) Recipient(ctx context.Context, handle string) (u capsule.User, err error) {
	err = p.DB.QueryRow(ctx, "SELECT id::text,username FROM users WHERE username=$1", handle).Scan(&u.ID, &u.Username)
	return u, translate(err)
}

func (p Postgres) SaveDraft(ctx context.Context, owner string, d capsule.Draft) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := saveDraft(ctx, tx, owner, d); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func saveDraft(ctx context.Context, tx pgx.Tx, owner string, d capsule.Draft) error {
	if d.RecipientID != "" && d.RecipientID != owner {
		if err := checkContact(ctx, tx, owner, d.RecipientID); err != nil {
			return err
		}
	}
	if err := lockDraftID(ctx, tx, d.ID); err != nil {
		return err
	}
	discarded, err := draftDiscarded(ctx, tx, owner, d.ID)
	if err != nil {
		return err
	}
	if discarded {
		return capsule.ErrConflict
	}
	var id string
	err = tx.QueryRow(ctx, `
		INSERT INTO capsules(id,owner_id,recipient_id,title,message,visibility,discovery_mode,center,radius_m,unlock_at)
		VALUES($1::uuid,$2::uuid,NULLIF($3,'')::uuid,$4,$5,$6,$7,
			ST_SetSRID(ST_MakePoint($8,$9),4326)::geography,$10,$11)
		ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE capsules.owner_id=excluded.owner_id
			AND capsules.title=excluded.title AND capsules.message=excluded.message
			AND capsules.visibility=excluded.visibility AND capsules.recipient_id IS NOT DISTINCT FROM excluded.recipient_id
			AND capsules.discovery_mode=excluded.discovery_mode AND ST_Equals(capsules.center::geometry,excluded.center::geometry)
			AND capsules.radius_m=excluded.radius_m AND capsules.unlock_at=excluded.unlock_at
		RETURNING id::text`,
		d.ID, owner, d.RecipientID, d.Title, d.Message, d.Visibility, d.DiscoveryMode, d.Center.Longitude, d.Center.Latitude, d.RadiusM, d.UnlockAt).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return capsule.ErrConflict
	}
	return translate(err)
}

func lockDraft(ctx context.Context, tx pgx.Tx, owner, id string) (sealed bool, err error) {
	err = tx.QueryRow(ctx, "SELECT sealed_at IS NOT NULL FROM capsules WHERE id=$1::uuid AND owner_id=$2::uuid FOR UPDATE", id, owner).Scan(&sealed)
	if err != nil {
		return false, translate(err)
	}
	discarded, err := draftDiscarded(ctx, tx, owner, id)
	if discarded {
		return false, capsule.ErrMissing
	}
	return sealed, err
}

func (p Postgres) Attachment(ctx context.Context, owner, id, kind string) (a capsule.Attachment, err error) {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return a, err
	}
	defer tx.Rollback(ctx)
	sealed, err := lockDraft(ctx, tx, owner, id)
	if err != nil {
		return a, err
	}
	if sealed {
		return a, capsule.ErrConflict
	}
	mediaID := uuid.NewString()
	err = tx.QueryRow(ctx, `
		INSERT INTO media(id,capsule_id,kind,object_key) VALUES($1::uuid,$2::uuid,$3,$4)
		ON CONFLICT(capsule_id,kind) DO UPDATE SET kind=excluded.kind
		RETURNING id::text,kind,object_key`, mediaID, id, kind, "capsules/"+id+"/"+mediaID).Scan(&a.ID, &a.Kind, &a.Key)
	if err != nil {
		return a, translate(err)
	}
	return a, tx.Commit(ctx)
}

const attachmentsSQL = "SELECT id::text,kind,object_key,coalesce(version_id,'') FROM media WHERE capsule_id=$1::uuid ORDER BY kind"

type queryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

func attachments(ctx context.Context, q queryer, id string) ([]capsule.Attachment, error) {
	rows, err := q.Query(ctx, attachmentsSQL, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []capsule.Attachment
	for rows.Next() {
		var item capsule.Attachment
		if err := rows.Scan(&item.ID, &item.Kind, &item.Key, &item.Version); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func (p Postgres) DraftAttachments(ctx context.Context, owner, id string) ([]capsule.Attachment, bool, error) {
	var sealed bool
	if err := p.DB.QueryRow(ctx, `
		SELECT sealed_at IS NOT NULL FROM capsules c WHERE id=$1::uuid AND owner_id=$2::uuid
			AND NOT EXISTS (SELECT 1 FROM capsule_draft_discards d WHERE d.capsule_id=c.id AND d.owner_id=c.owner_id)`, id, owner).Scan(&sealed); err != nil {
		return nil, false, translate(err)
	}
	items, err := attachments(ctx, p.DB, id)
	return items, sealed, err
}

func (p Postgres) Publish(ctx context.Context, owner, id, recipient string, validated []capsule.Attachment) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	sealed, err := lockDraft(ctx, tx, owner, id)
	if err != nil {
		return err
	}
	invited, err := checkInvitationRecipient(ctx, tx, id, recipient)
	if err != nil || sealed {
		return err
	}
	var target string
	if err := tx.QueryRow(ctx, `SELECT coalesce(NULLIF($2,''),recipient_id::text,'') FROM capsules WHERE id=$1::uuid`, id, recipient).Scan(&target); err != nil {
		return err
	}
	if target != "" && target != owner {
		if err := checkContact(ctx, tx, owner, target); err != nil {
			return err
		}
	}
	items, err := attachments(ctx, tx, id)
	if err != nil {
		return err
	}
	if len(items) != len(validated) {
		return capsule.ErrConflict
	}
	for i, item := range items {
		if item.ID != validated[i].ID || validated[i].Version == "" {
			return capsule.ErrConflict
		}
		if _, err := tx.Exec(ctx, "UPDATE media SET version_id=$1 WHERE id=$2::uuid", validated[i].Version, item.ID); err != nil {
			return err
		}
	}
	result, err := tx.Exec(ctx, `
		UPDATE capsules SET sealed_at=clock_timestamp(),
			recipient_id=CASE WHEN $2 THEN NULLIF($3,'')::uuid ELSE recipient_id END
		WHERE id=$1::uuid AND (message <> '' OR EXISTS(SELECT 1 FROM media WHERE capsule_id=$1::uuid))`, id, invited, recipient)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrInvalid
	}
	if _, err := tx.Exec(ctx, "INSERT INTO outbox(kind,capsule_id) VALUES('capsule.published',$1::uuid)", id); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p Postgres) Nearby(ctx context.Context, user string, point capsule.Point, candidates []string) ([]capsule.Card, error) {
	rows, err := p.DB.Query(ctx, `
		WITH origin AS (SELECT ST_SetSRID(ST_MakePoint($2,$3),4326)::geography AS loc)
		SELECT id::text,title,visibility,discovery_mode,radius_m,unlock_at,
			ST_Y(center::geometry),ST_X(center::geometry),ST_Distance(center,loc)
		FROM visible_capsules($1) c,origin WHERE
			((visibility='public' AND ($4::text[] IS NULL OR id::text=ANY($4::text[]))) OR recipient_id=$1::uuid)
			AND ST_DWithin(center,loc,2000)
		ORDER BY ST_Distance(center,loc),id LIMIT 40`, user, point.Longitude, point.Latitude, candidates)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]capsule.Card, 0)
	var ids []string
	for rows.Next() {
		var card capsule.Card
		var center capsule.Point
		var distance float64
		if err := rows.Scan(&card.ID, &card.Title, &card.Visibility, &card.DiscoveryMode, &card.RadiusM, &card.UnlockAt, &center.Latitude, &center.Longitude, &distance); err != nil {
			return nil, err
		}
		card.DistanceM = int(distance + 0.5)
		if card.DiscoveryMode == "pin" {
			card.Center = &center
		} else {
			card.DistanceM = (card.DistanceM + 5) / 10 * 10
		}
		result = append(result, card)
		if card.Visibility == "private" {
			ids = append(ids, card.ID)
		}
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return result, p.recordFinds(ctx, user, ids)
}

func (p Postgres) Radar(ctx context.Context, user, id string, point capsule.Point) (capsule.Radar, error) {
	var distance, bearing float64
	err := p.DB.QueryRow(ctx, `
		WITH origin AS (SELECT ST_SetSRID(ST_MakePoint($3,$4),4326)::geography AS loc)
		SELECT ST_Distance(loc,center),coalesce(degrees(ST_Azimuth(loc,center)),0) FROM visible_capsules($2) c,origin
		WHERE id=$1::uuid
			AND ST_DWithin(center,loc,2000)`, id, user, point.Longitude, point.Latitude).Scan(&distance, &bearing)
	if err == nil {
		err = p.recordFinds(ctx, user, []string{id})
	}
	return capsule.Radar{Bearing: int(bearing/10+0.5) * 10 % 360, DistanceM: int(distance/10+0.5) * 10}, translate(err)
}

func (p Postgres) Unlock(ctx context.Context, user, id string, sample capsule.Sample, check func(time.Time, time.Time, float64, int, capsule.Sample) error) (capsule.Unlock, error) {
	tx, err := p.DB.Begin(ctx)
	result := capsule.Unlock{CapsuleID: id}
	if err != nil {
		return result, err
	}
	defer tx.Rollback(ctx)
	err = tx.QueryRow(ctx, "SELECT unlocked_at FROM unlocks JOIN visible_capsules($2) c ON c.id=capsule_id WHERE capsule_id=$1::uuid AND user_id=$2::uuid", id, user).Scan(&result.UnlockedAt)
	if err == nil {
		return result, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return result, err
	}
	var now, opens time.Time
	var radius int
	var center capsule.Point
	err = tx.QueryRow(ctx, `
		SELECT clock_timestamp(),unlock_at,radius_m,ST_Y(center::geometry),ST_X(center::geometry) FROM visible_capsules($2) c
		WHERE id=$1::uuid`, id, user).Scan(&now, &opens, &radius, &center.Latitude, &center.Longitude)
	if err != nil {
		return result, translate(err)
	}
	if err := check(now, opens, 0, radius, sample); err != nil {
		return result, err
	}
	var distance float64
	err = tx.QueryRow(ctx, `SELECT ST_Distance(ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,
		ST_SetSRID(ST_MakePoint($3,$4),4326)::geography)`, sample.Longitude, sample.Latitude, center.Longitude, center.Latitude).Scan(&distance)
	if err != nil {
		return result, err
	}
	if err := check(now, opens, distance, radius, sample); err != nil {
		return result, err
	}
	err = tx.QueryRow(ctx, `INSERT INTO unlocks(capsule_id,user_id) VALUES($1::uuid,$2::uuid)
		ON CONFLICT DO NOTHING RETURNING unlocked_at`, id, user).Scan(&result.UnlockedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		err = tx.QueryRow(ctx, "SELECT unlocked_at FROM unlocks JOIN visible_capsules($2) c ON c.id=capsule_id WHERE capsule_id=$1::uuid AND user_id=$2::uuid", id, user).Scan(&result.UnlockedAt)
		return result, err
	}
	if err != nil {
		return result, err
	}
	if _, err := tx.Exec(ctx, "INSERT INTO outbox(kind,capsule_id,user_id) VALUES('capsule.unlocked',$1::uuid,$2::uuid)", id, user); err != nil {
		return result, err
	}
	if err = advanceJourney(ctx, tx, user, id); err != nil {
		return result, err
	}
	return result, tx.Commit(ctx)
}

func (p Postgres) Content(ctx context.Context, user, id string) (body capsule.Content, items []capsule.Attachment, err error) {
	err = p.DB.QueryRow(ctx, `
		SELECT c.title,c.message,sender.username,u.unlocked_at
		FROM visible_capsules($2) c
		JOIN users sender ON sender.id=c.owner_id
		LEFT JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=$2::uuid
		WHERE c.id=$1::uuid AND c.sealed_at IS NOT NULL AND (c.visibility='public' OR c.recipient_id=$2::uuid)`,
		id, user).Scan(&body.Title, &body.Message, &body.SenderUsername, &body.UnlockedAt)
	if err != nil {
		return capsule.Content{}, nil, translate(err)
	}
	if body.UnlockedAt == nil {
		return capsule.Content{}, nil, capsule.ErrLocked
	}
	items, err = attachments(ctx, p.DB, id)
	return body, items, err
}

func (p Postgres) Inbox(ctx context.Context, user string, page *capsule.ListPage) ([]capsule.InboxItem, error) {
	rows, err := p.DB.Query(ctx, `
		SELECT c.id::text, c.title, c.unlock_at,
			CASE
				WHEN u.capsule_id IS NOT NULL THEN 'opened'
				WHEN clock_timestamp() >= c.unlock_at THEN 'due'
				ELSE 'not_due'
			END
		FROM visible_capsules($1) c
		LEFT JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=c.recipient_id
		WHERE c.recipient_id=$1::uuid AND c.visibility='private' AND c.sealed_at IS NOT NULL
		    AND ($2::timestamptz IS NULL OR (c.unlock_at,c.id)>($2,$3::uuid))
		ORDER BY c.unlock_at, c.id LIMIT $4::int`, listArgs(user, page)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []capsule.InboxItem
	for rows.Next() {
		var item capsule.InboxItem
		if err := rows.Scan(&item.CapsuleID, &item.Title, &item.UnlockAt, &item.Status); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p Postgres) Opening(ctx context.Context, user, id string) (item capsule.InboxItem, err error) {
	err = p.DB.QueryRow(ctx, `
		SELECT c.id::text,c.title,c.unlock_at,
			CASE WHEN u.capsule_id IS NOT NULL THEN 'opened'
				WHEN clock_timestamp() >= c.unlock_at THEN 'due'
				ELSE 'not_due' END
		FROM visible_capsules($2) c LEFT JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=$2::uuid
		WHERE c.id=$1::uuid AND c.sealed_at IS NOT NULL AND (c.visibility='public' OR c.recipient_id=$2::uuid)`,
		id, user).Scan(&item.CapsuleID, &item.Title, &item.UnlockAt, &item.Status)
	return item, translate(err)
}

func (p Postgres) Passport(ctx context.Context, user string, cursor *capsule.Unlock) ([]capsule.Entry, error) {
	var timestamp *time.Time
	var id string
	if cursor != nil {
		timestamp = &cursor.UnlockedAt
		id = cursor.CapsuleID
	}
	rows, err := p.DB.Query(ctx, `
		SELECT p.capsule_id::text,p.unlocked_at,c.title FROM passport p JOIN visible_capsules($1) c ON c.id=p.capsule_id
		WHERE p.user_id=$1::uuid AND ($2::timestamptz IS NULL OR (p.unlocked_at,p.capsule_id)<($2,NULLIF($3,'')::uuid))
		ORDER BY p.unlocked_at DESC,p.capsule_id DESC LIMIT 40`, user, timestamp, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]capsule.Entry, 0)
	for rows.Next() {
		var entry capsule.Entry
		if err := rows.Scan(&entry.CapsuleID, &entry.UnlockedAt, &entry.Title); err != nil {
			return nil, err
		}
		result = append(result, entry)
	}
	return result, rows.Err()
}
