package store

import (
	"context"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) CreateMeetup(ctx context.Context, user string, req capsule.MeetupRequest) error {
	var allowed bool
	if err := p.DB.QueryRow(ctx, "SELECT can_contact($1::uuid,$2::uuid) AND can_contact($2,$1)", user, req.PartnerID).Scan(&allowed); err != nil {
		return err
	}
	if !allowed {
		return capsule.ErrMissing
	}
	result, err := p.DB.Exec(ctx, `
        INSERT INTO meetups(id, creator_id, invitee_id, starts_at, ends_at)
        SELECT $1::uuid, $2::uuid, $3::uuid, $4::timestamptz, $5::timestamptz
        WHERE clock_timestamp() < $5 AND can_contact($2,$3) AND can_contact($3,$2)
        ON CONFLICT (id) DO NOTHING`, req.ID, user, req.PartnerID, req.StartsAt, req.EndsAt)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() == 1 {
		return nil
	}

	// A retry may arrive after the original window has closed.
	var matches, otherCreator, expired bool
	err = p.DB.QueryRow(ctx, `
        SELECT EXISTS(SELECT 1 FROM meetups WHERE id=$1::uuid AND creator_id=$2::uuid
            AND invitee_id=$3::uuid AND starts_at=$4 AND ends_at=$5),
            EXISTS(SELECT 1 FROM meetups WHERE id=$1::uuid AND creator_id<>$2::uuid),
            clock_timestamp() >= $5::timestamptz`, req.ID, user, req.PartnerID, req.StartsAt, req.EndsAt).
		Scan(&matches, &otherCreator, &expired)
	if err != nil || matches {
		return err
	}
	if otherCreator {
		return capsule.ErrMissing
	}
	if expired {
		return capsule.ErrMeetupExpired
	}
	return capsule.ErrConflict
}

// Only a detail request can read its own point and, after both visits, the other note.
const meetupSQL = `
    SELECT m.id::text, partner.username, m.creator_id=$1::uuid, m.starts_at, m.ends_at,
        m.accepted_at IS NOT NULL, clock_timestamp(),
        mine.user_id IS NOT NULL, peer.user_id IS NOT NULL,
        mine.visited_at IS NOT NULL, peer.visited_at IS NOT NULL,
        CASE WHEN $2::uuid IS NOT NULL THEN ST_Y(mine.center::geometry) END,
        CASE WHEN $2::uuid IS NOT NULL THEN ST_X(mine.center::geometry) END,
        CASE WHEN $2::uuid IS NOT NULL THEN COALESCE(mine.radius_m, 0) ELSE 0 END,
        CASE WHEN $2::uuid IS NOT NULL AND mine.visited_at IS NOT NULL AND peer.visited_at IS NOT NULL
            THEN peer.message ELSE '' END
    FROM meetups m
    JOIN users partner ON partner.id=CASE WHEN m.creator_id=$1::uuid THEN m.invitee_id ELSE m.creator_id END
    LEFT JOIN meetup_notes mine ON mine.meetup_id=m.id AND mine.user_id=$1::uuid
    LEFT JOIN meetup_notes peer ON peer.meetup_id=m.id AND peer.user_id=partner.id
    WHERE (m.creator_id=$1::uuid OR m.invitee_id=$1::uuid)
        AND can_contact(m.creator_id,m.invitee_id) AND can_contact(m.invitee_id,m.creator_id)
        AND ($2::uuid IS NULL OR m.id=$2::uuid)
    ORDER BY m.created_at DESC, m.id`

func scanMeetup(row pgx.Row) (capsule.MeetupDetail, error) {
	var detail capsule.MeetupDetail
	var accepted bool
	var now time.Time
	var latitude, longitude *float64
	err := row.Scan(&detail.ID, &detail.PartnerUsername, &detail.IsCreator, &detail.StartsAt, &detail.EndsAt,
		&accepted, &now, &detail.Sealed, &detail.PartnerSealed, &detail.Visited, &detail.PartnerVisited,
		&latitude, &longitude, &detail.RadiusM, &detail.Message)
	if err != nil {
		return capsule.MeetupDetail{}, translate(err)
	}
	if latitude != nil && longitude != nil {
		detail.Center = &capsule.Point{Latitude: *latitude, Longitude: *longitude}
	}
	detail.State = detail.StateAt(now, accepted)
	return detail, nil
}

func (p Postgres) Meetups(ctx context.Context, user string) ([]capsule.Meetup, error) {
	rows, err := p.DB.Query(ctx, meetupSQL, user, nil)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []capsule.Meetup
	for rows.Next() {
		detail, err := scanMeetup(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, detail.Meetup)
	}
	return items, rows.Err()
}

func (p Postgres) Meetup(ctx context.Context, user, id string) (capsule.MeetupDetail, error) {
	return scanMeetup(p.DB.QueryRow(ctx, meetupSQL, user, id))
}

type lockedMeetup struct {
	capsule.MeetupWindow
	invitee  string
	accepted bool
	now      time.Time
}

// All changes lock the same parent first. Read the clock and notes after any lock wait.
func (p Postgres) changeMeetup(ctx context.Context, user, id string, change func(pgx.Tx, lockedMeetup) error) error {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var m lockedMeetup
	err = tx.QueryRow(ctx, `
        SELECT starts_at, ends_at, invitee_id::text, accepted_at IS NOT NULL FROM meetups
        WHERE id=$1::uuid AND (creator_id=$2::uuid OR invitee_id=$2::uuid) AND can_contact(creator_id,invitee_id) AND can_contact(invitee_id,creator_id) FOR UPDATE`, id, user).
		Scan(&m.StartsAt, &m.EndsAt, &m.invitee, &m.accepted)
	if err != nil {
		return translate(err)
	}
	if err := tx.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&m.now); err != nil {
		return err
	}
	if err := change(tx, m); err != nil {
		return translate(err)
	}
	return tx.Commit(ctx)
}

func (p Postgres) AcceptMeetup(ctx context.Context, user, id string) error {
	return p.changeMeetup(ctx, user, id, func(tx pgx.Tx, m lockedMeetup) error {
		if user != m.invitee {
			return capsule.ErrMissing
		}
		if m.accepted {
			return nil
		}
		if !m.now.Before(m.EndsAt) {
			return capsule.ErrMeetupExpired
		}
		_, err := tx.Exec(ctx, "UPDATE meetups SET accepted_at=$2 WHERE id=$1::uuid", id, m.now)
		return err
	})
}

func (p Postgres) SealMeetup(ctx context.Context, user, id string, note capsule.MeetupNote) error {
	return p.changeMeetup(ctx, user, id, func(tx pgx.Tx, m lockedMeetup) error {
		var sealed, identical, overlaps bool
		err := tx.QueryRow(ctx, `
            SELECT count(*) FILTER (WHERE user_id=$2::uuid)>0,
                count(*) FILTER (WHERE user_id=$2::uuid AND message=$3 AND radius_m=$4
                    AND ST_Equals(center::geometry, ST_SetSRID(ST_MakePoint($5,$6),4326)))>0,
                count(*) FILTER (WHERE user_id<>$2::uuid AND
                    ST_DWithin(center, ST_SetSRID(ST_MakePoint($5,$6),4326)::geography, radius_m + $4))>0
            FROM meetup_notes WHERE meetup_id=$1::uuid`,
			id, user, note.Message, note.RadiusM, note.Center.Longitude, note.Center.Latitude).
			Scan(&sealed, &identical, &overlaps)
		if err != nil || identical {
			return err
		}
		if sealed {
			return capsule.ErrConflict
		}
		if !m.now.Before(m.EndsAt) {
			return capsule.ErrMeetupExpired
		}
		if !m.accepted {
			return capsule.ErrMeetupNotReady
		}
		if overlaps {
			return capsule.ErrMeetupSamePoint
		}
		_, err = tx.Exec(ctx, `
            INSERT INTO meetup_notes(meetup_id,user_id,message,radius_m,center)
            VALUES($1::uuid,$2::uuid,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326)::geography)`,
			id, user, note.Message, note.RadiusM, note.Center.Longitude, note.Center.Latitude)
		return err
	})
}

func (p Postgres) VisitMeetup(ctx context.Context, user, id string, sample capsule.Sample) error {
	return p.changeMeetup(ctx, user, id, func(tx pgx.Tx, m lockedMeetup) error {
		var visited, ready bool
		var distance float64
		var radius int
		err := tx.QueryRow(ctx, `
            SELECT mine.visited_at IS NOT NULL, mine.user_id IS NOT NULL AND peer.user_id IS NOT NULL,
                COALESCE(mine.radius_m,0),
                COALESCE(ST_Distance(mine.center, ST_SetSRID(ST_MakePoint($3,$4),4326)::geography),0)
            FROM meetups m
            LEFT JOIN meetup_notes mine ON mine.meetup_id=m.id AND mine.user_id=$2::uuid
            LEFT JOIN meetup_notes peer ON peer.meetup_id=m.id AND peer.user_id<>$2::uuid
            WHERE m.id=$1::uuid`, id, user, sample.Longitude, sample.Latitude).
			Scan(&visited, &ready, &radius, &distance)
		if err != nil || visited {
			return err
		}
		if !m.now.Before(m.EndsAt) {
			return capsule.ErrMeetupExpired
		}
		if !m.accepted || !ready {
			return capsule.ErrMeetupNotReady
		}
		if err := m.CanVisit(m.now, distance, radius, sample); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `UPDATE meetup_notes SET visited_at=$3
            WHERE meetup_id=$1::uuid AND user_id=$2::uuid AND visited_at IS NULL`, id, user, m.now)
		return err
	})
}
