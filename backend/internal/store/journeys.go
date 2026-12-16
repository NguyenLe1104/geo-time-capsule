package store

import (
	"bytes"
	"context"
	"errors"

	"geotimecapsule/internal/capsule"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Both links enter through /invitations/claim. Serialize allocation across
// the two tables so a printed QR cannot shadow a private invitation.
func reserveCode(ctx context.Context, tx pgx.Tx, hash []byte, venue bool) error {
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended(encode($1::bytea,'hex'),92811))`, hash); err != nil {
		return err
	}
	var taken bool
	err := tx.QueryRow(ctx, `SELECT CASE WHEN $2 THEN EXISTS(SELECT FROM capsule_invitations WHERE code_hash=$1)
  ELSE EXISTS(SELECT FROM journeys WHERE code_hash=$1) END`, hash, venue).Scan(&taken)
	if err != nil {
		return err
	}
	if taken {
		return capsule.ErrConflict
	}
	return nil
}

func (p Postgres) CreateJourney(ctx context.Context, user string, req capsule.JourneyRequest, hash [32]byte, codeHash []byte) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = lockDraftID(ctx, tx, req.ID); err != nil {
		return err
	}
	var owner string
	var original, code []byte
	err = tx.QueryRow(ctx, "SELECT owner_id::text,request_hash,code_hash FROM journeys WHERE id=$1::uuid", req.ID).Scan(&owner, &original, &code)
	if err == nil {
		if owner != user {
			return capsule.ErrMissing
		}
		if !bytes.Equal(original, hash[:]) || !bytes.Equal(code, codeHash) {
			return capsule.ErrConflict
		}
		return nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	// Charge each recipient, or one issuance for a self-service QR.
	for range max(1, len(req.RecipientIDs)) {
		if err = chargeInvite(ctx, tx, user, ""); err != nil {
			return err
		}
	}
	if codeHash != nil {
		if err = reserveCode(ctx, tx, codeHash, true); err != nil {
			return err
		}
	}
	result, err := tx.Exec(ctx, `INSERT INTO journeys(id,owner_id,kind,title,unlock_at,steps,request_hash,code_hash,expires_at)
 SELECT $1::uuid,$2::uuid,$3::text,$4,$5::timestamptz,$6,$7,$8,CASE WHEN $3='venue' THEN deadline END
 FROM (SELECT clock_timestamp()+interval '168 hours' deadline) t WHERE $3<>'venue' OR $5<=deadline`,
		req.ID, user, req.Kind, req.Title, req.UnlockAt, len(req.Stops), hash[:], codeHash)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrInvalid
	}
	for i, stop := range req.Stops {
		_, err = tx.Exec(ctx, `INSERT INTO journey_stops(journey_id,position,center,radius_m,message)
    VALUES($1::uuid,$2,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,$5,$6)`, req.ID, i+1, stop.Center.Longitude, stop.Center.Latitude, stop.RadiusM, stop.Message)
		if err != nil {
			return translate(err)
		}
	}
	if len(req.Stops) > 1 {
		var overlap bool
		err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT FROM journey_stops a JOIN journey_stops b USING(journey_id)
    WHERE a.journey_id=$1::uuid AND a.position<b.position AND ST_DWithin(a.center,b.center,a.radius_m+b.radius_m))`, req.ID).Scan(&overlap)
		if err != nil {
			return err
		}
		if overlap {
			return capsule.ErrJourneyOverlap
		}
	}
	for _, u := range req.RecipientIDs {
		if err = issueStop(ctx, tx, req.ID, u, 1); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// There is no capsule, inbox entry or notification for a future stop.
func issueStop(ctx context.Context, tx pgx.Tx, id, user string, position int) error {
	box := uuid.NewString()
	result, err := tx.Exec(ctx, `INSERT INTO capsules(id,owner_id,recipient_id,title,message,visibility,discovery_mode,center,radius_m,unlock_at,sealed_at)
 SELECT $4::uuid,j.owner_id,u.id,j.title || CASE WHEN j.steps=1 THEN '' ELSE ' · ' || s.position || '/' || j.steps END,
 s.message,'private','pin',s.center,s.radius_m,j.unlock_at,clock_timestamp()
 FROM journeys j JOIN journey_stops s ON s.journey_id=j.id JOIN users u ON u.id=$2::uuid
 WHERE j.id=$1::uuid AND s.position=$3 AND j.removed_at IS NULL
 AND can_contact(j.owner_id,u.id) AND can_contact(u.id,j.owner_id)`, id, user, position, box)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() != 1 {
		return capsule.ErrMissing
	}
	if _, err = tx.Exec(ctx, `INSERT INTO journey_entries(journey_id,recipient_id,position,capsule_id)
 VALUES($1::uuid,$2::uuid,$3,$4::uuid)`, id, user, position, box); err != nil {
		return translate(err)
	}
	_, err = tx.Exec(ctx, "INSERT INTO outbox(kind,capsule_id) VALUES('capsule.published',$1::uuid)", box)
	return err
}

func advanceJourney(ctx context.Context, tx pgx.Tx, user, box string) error {
	var id string
	var position, steps int
	var removed bool
	err := tx.QueryRow(ctx, `SELECT j.id::text,e.position,j.steps,j.removed_at IS NOT NULL
 FROM journeys j JOIN journey_entries e ON j.id=e.journey_id
 WHERE e.capsule_id=$1::uuid AND e.recipient_id=$2::uuid FOR UPDATE OF j`, box, user).Scan(&id, &position, &steps, &removed)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if removed {
		return capsule.ErrMissing
	}
	if _, err = tx.Exec(ctx, `UPDATE journey_entries SET found_at=clock_timestamp() WHERE capsule_id=$1::uuid AND found_at IS NULL`, box); err != nil {
		return err
	}
	if position == steps {
		return nil
	}
	return issueStop(ctx, tx, id, user, position+1)
}

func (p Postgres) Journeys(ctx context.Context, user string, page *capsule.ListPage) ([]capsule.JourneySummary, error) {
	rows, err := p.DB.Query(ctx, `
		SELECT j.id::text,j.kind,j.title,j.unlock_at,j.steps,j.expires_at,j.revoked_at IS NOT NULL,
		       counts.claimed,counts.found,counts.opened,j.created_at
		FROM (
		    SELECT id,kind,title,unlock_at,steps,expires_at,revoked_at,created_at
		    FROM journeys WHERE owner_id=$1::uuid AND removed_at IS NULL
		      AND ($2::timestamptz IS NULL OR created_at<$2 OR (created_at=$2 AND id>$3::uuid))
		    ORDER BY created_at DESC,id LIMIT $4::int
		) j
		CROSS JOIN LATERAL (
		    SELECT count(*) FILTER(WHERE e.position=1) AS claimed,
		           count(*) FILTER(WHERE e.position=1 AND e.found_at IS NOT NULL) AS found,
		           count(*) FILTER(WHERE e.position=j.steps AND u.unlocked_at IS NOT NULL) AS opened
		    FROM journey_entries e
		    LEFT JOIN unlocks u ON u.capsule_id=e.capsule_id AND u.user_id=e.recipient_id
		    WHERE e.journey_id=j.id
		) counts
		ORDER BY j.created_at DESC,j.id`, listArgs(user, page)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []capsule.JourneySummary
	for rows.Next() {
		var j capsule.JourneySummary
		if err = rows.Scan(&j.ID, &j.Kind, &j.Title, &j.UnlockAt, &j.Steps, &j.ExpiresAt, &j.Revoked, &j.Claimed, &j.Found, &j.Opened, &j.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, j)
	}
	return items, rows.Err()
}

func (p Postgres) RevokeJourney(ctx context.Context, user, id string) error {
	result, err := p.DB.Exec(ctx, `UPDATE journeys SET revoked_at=coalesce(revoked_at,clock_timestamp())
 WHERE id=$1::uuid AND owner_id=$2::uuid AND kind='venue' AND removed_at IS NULL`, id, user)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrMissing
	}
	return nil
}

func claimVenue(ctx context.Context, tx pgx.Tx, user string, hash [32]byte) (capsule.InviteReceipt, error) {
	var empty capsule.InviteReceipt
	var id string
	var revoked bool
	err := tx.QueryRow(ctx, `SELECT id::text,revoked_at IS NOT NULL FROM journeys WHERE code_hash=$1 AND kind='venue'
   AND removed_at IS NULL AND owner_id<>$2::uuid AND can_contact(owner_id,$2) AND can_contact($2,owner_id) FOR UPDATE`, hash[:], user).Scan(&id, &revoked)
	if err != nil {
		return empty, translate(err)
	}
	var expired, claimed, full bool
	err = tx.QueryRow(ctx, `SELECT expires_at<=clock_timestamp(),
 EXISTS(SELECT FROM journey_entries WHERE journey_id=j.id AND recipient_id=$2::uuid),
 (SELECT count(*) FROM journey_entries WHERE journey_id=j.id)>=$3
 FROM journeys j WHERE id=$1::uuid`, id, user, capsule.VenueCapacity).Scan(&expired, &claimed, &full)
	if err != nil {
		return empty, err
	}
	switch {
	case claimed:
		return capsule.InviteReceipt{Published: true}, nil
	case revoked:
		return empty, capsule.ErrInviteRevoked
	case expired:
		return empty, capsule.ErrInviteExpired
	case full:
		return empty, capsule.ErrJourneyFull
	}
	if err = issueStop(ctx, tx, id, user, 1); err != nil {
		return empty, err
	}
	return capsule.InviteReceipt{Published: true}, tx.Commit(ctx)
}

// The caller passes only IDs included in an authorized discovery response.
func (p Postgres) recordFinds(ctx context.Context, user string, ids []string) error {
	if len(ids) == 0 {
		return nil
	}
	_, err := p.DB.Exec(ctx, `UPDATE journey_entries SET found_at=clock_timestamp()
 WHERE found_at IS NULL AND recipient_id=$1::uuid AND capsule_id=ANY($2::uuid[])`, user, ids)
	return err
}

func removeJourney(ctx context.Context, tx pgx.Tx, box string) error {
	var id string
	err := tx.QueryRow(ctx, `UPDATE journeys SET removed_at=coalesce(removed_at,clock_timestamp())
 WHERE id=(SELECT journey_id FROM journey_entries WHERE capsule_id=$1::uuid) RETURNING id::text`, box).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `UPDATE capsules SET removed_at=clock_timestamp()
 WHERE removed_at IS NULL AND id IN (SELECT capsule_id FROM journey_entries WHERE journey_id=$1::uuid)`, id)
	return err
}
