package store

import (
	"context"
	"errors"
	"github.com/google/uuid"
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
        coalesce(opened.message,''),coalesce(opened.mine,''),opened.opened_at,
        coalesce(a.object_key,''),coalesce(a.version_id,''),coalesce(b.object_key,''),coalesce(b.version_id,'')
    FROM meetups m
    JOIN users partner ON partner.id=CASE WHEN m.creator_id=$1::uuid THEN m.invitee_id ELSE m.creator_id END
    LEFT JOIN meetup_notes mine ON mine.meetup_id=m.id AND mine.user_id=$1::uuid
    LEFT JOIN meetup_notes peer ON peer.meetup_id=m.id AND peer.user_id=partner.id
    LEFT JOIN LATERAL (
        SELECT peer.message, mine.message AS mine, greatest(mine.visited_at,peer.visited_at) AS opened_at
        WHERE $2::uuid IS NOT NULL AND mine.visited_at IS NOT NULL AND peer.visited_at IS NOT NULL
    ) opened ON true
    LEFT JOIN meetup_recordings a ON opened.opened_at IS NOT NULL AND a.meetup_id=m.id AND a.user_id=partner.id
    LEFT JOIN meetup_recordings b ON opened.opened_at IS NOT NULL AND b.meetup_id=m.id AND b.user_id=$1::uuid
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
		&latitude, &longitude, &detail.RadiusM, &detail.Message, &detail.MyMessage, &detail.OpenedAt,
		&detail.Audio.Key, &detail.Audio.Version, &detail.MyAudio.Key, &detail.MyAudio.Version)
	detail.Audio.Kind, detail.MyAudio.Kind = capsule.MediaAudio, capsule.MediaAudio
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
                    AND $7::boolean=EXISTS(SELECT FROM meetup_recordings WHERE meetup_id=$1 AND user_id=$2 AND version_id IS NOT NULL)
                    AND ST_Equals(center::geometry, ST_SetSRID(ST_MakePoint($5,$6),4326)))>0,
                count(*) FILTER (WHERE user_id<>$2::uuid AND
                    ST_DWithin(center, ST_SetSRID(ST_MakePoint($5,$6),4326)::geography, radius_m + $4))>0
            FROM meetup_notes WHERE meetup_id=$1::uuid`,
			id, user, note.Message, note.RadiusM, note.Center.Longitude, note.Center.Latitude, note.Audio).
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
		if note.Audio {
			result, err := tx.Exec(ctx, `UPDATE meetup_recordings SET version_id=$3 WHERE meetup_id=$1::uuid AND user_id=$2::uuid AND version_id IS NULL`, id, user, note.AudioVersion)
			if err != nil {
				return err
			}
			if result.RowsAffected() != 1 || note.AudioVersion == "" {
				return capsule.ErrMedia
			}
		} else if _, err = tx.Exec(ctx, `DELETE FROM meetup_recordings WHERE meetup_id=$1::uuid AND user_id=$2::uuid`, id, user); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
            INSERT INTO meetup_notes(meetup_id,user_id,message,radius_m,center)
            VALUES($1::uuid,$2::uuid,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326)::geography)`,
			id, user, note.Message, note.RadiusM, note.Center.Longitude, note.Center.Latitude)
		return err
	})
}

func (p Postgres) MeetupRecording(ctx context.Context, user, id string, create bool) (capsule.Attachment, error) {
	a := capsule.Attachment{Kind: capsule.MediaAudio}
	err := p.changeMeetup(ctx, user, id, func(tx pgx.Tx, m lockedMeetup) error {
		if !m.accepted {
			return capsule.ErrMeetupNotReady
		}
		var sealed bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT FROM meetup_notes WHERE meetup_id=$1::uuid AND user_id=$2::uuid)", id, user).Scan(&sealed); err != nil {
			return err
		}
		if create && sealed {
			return capsule.ErrConflict
		}
		if !sealed && !m.now.Before(m.EndsAt) {
			return capsule.ErrMeetupExpired
		}
		if create {
			if _, err := tx.Exec(ctx, `INSERT INTO meetup_recordings(meetup_id,user_id,object_key) VALUES($1::uuid,$2::uuid,$3)
        ON CONFLICT DO NOTHING`, id, user, "capsules/meetups/"+id+"/"+uuid.NewString()); err != nil {
				return err
			}
		}
		err := tx.QueryRow(ctx, `SELECT object_key,coalesce(version_id,'') FROM meetup_recordings WHERE meetup_id=$1::uuid AND user_id=$2::uuid`, id, user).Scan(&a.Key, &a.Version)
		if errors.Is(err, pgx.ErrNoRows) {
			if sealed {
				return capsule.ErrConflict
			}
			return capsule.ErrMedia
		}
		return err
	})
	return a, err
}

func (p Postgres) MeetupMemories(ctx context.Context, user string) ([]capsule.MeetupMemory, error) {
	rows, err := p.DB.Query(ctx, `SELECT m.id::text,partner.username,greatest(mine.visited_at,peer.visited_at) AS opened_at
 FROM meetups m JOIN users partner ON partner.id=CASE WHEN m.creator_id=$1::uuid THEN m.invitee_id ELSE m.creator_id END
 JOIN meetup_notes mine ON mine.meetup_id=m.id AND mine.user_id=$1
 JOIN meetup_notes peer ON peer.meetup_id=m.id AND peer.user_id=partner.id
 WHERE $1 IN (m.creator_id,m.invitee_id) AND mine.visited_at IS NOT NULL AND peer.visited_at IS NOT NULL
 AND can_contact(m.creator_id,m.invitee_id) AND can_contact(m.invitee_id,m.creator_id)
 ORDER BY opened_at DESC,m.id`, user)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []capsule.MeetupMemory
	for rows.Next() {
		var item capsule.MeetupMemory
		if err = rows.Scan(&item.MeetupID, &item.PartnerUsername, &item.OpenedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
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
