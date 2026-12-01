package store

import (
	"context"
	"errors"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) Relay(ctx context.Context, publish func(capsule.Event) error) (bool, error) {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	e := capsule.Event{Version: 1}
	err = tx.QueryRow(ctx, `SELECT id::text,kind,capsule_id::text,coalesce(user_id::text,''),occurred_at
		FROM outbox WHERE published_at IS NULL ORDER BY occurred_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`).
		Scan(&e.ID, &e.Kind, &e.CapsuleID, &e.UserID, &e.OccurredAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := publish(e); err != nil {
		return false, err
	}
	if _, err := tx.Exec(ctx, "UPDATE outbox SET published_at=clock_timestamp() WHERE id=$1::uuid", e.ID); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

func (p Postgres) Oldest(ctx context.Context) (age float64, err error) {
	err = p.DB.QueryRow(ctx, "SELECT coalesce(extract(epoch FROM clock_timestamp()-min(occurred_at)),0) FROM outbox WHERE published_at IS NULL").Scan(&age)
	return
}

func (p Postgres) Timetable(ctx context.Context, id string) (at time.Time, err error) {
	err = p.DB.QueryRow(ctx, "SELECT unlock_at FROM capsules WHERE id=$1::uuid AND sealed_at IS NOT NULL", id).Scan(&at)
	return at, translate(err)
}

func (p Postgres) MarkDue(ctx context.Context, id string) ([]float64, error) {
	rows, err := p.DB.Query(ctx, `
	WITH due AS (
		SELECT id FROM capsules WHERE sealed_at IS NOT NULL AND time_reached_at IS NULL
			AND unlock_at<=clock_timestamp() AND ($1::text='' OR id=NULLIF($1,'')::uuid)
		ORDER BY unlock_at LIMIT 100 FOR UPDATE SKIP LOCKED
	), updated AS (
		UPDATE capsules c SET time_reached_at=clock_timestamp() FROM due WHERE c.id=due.id
		RETURNING c.id,extract(epoch FROM c.time_reached_at-c.unlock_at) AS lag
	), published AS (
		INSERT INTO outbox(kind,capsule_id) SELECT 'capsule.time_reached',id FROM updated RETURNING capsule_id
	)
	SELECT lag::double precision FROM updated JOIN published ON published.capsule_id=updated.id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []float64
	for rows.Next() {
		var v float64
		if err := rows.Scan(&v); err != nil {
			return nil, err
		}
		result = append(result, v)
	}
	return result, rows.Err()
}

func (p Postgres) ProjectPassport(ctx context.Context, e capsule.Event) error {
	_, err := p.DB.Exec(ctx, `INSERT INTO passport(capsule_id,user_id,unlocked_at)
		SELECT capsule_id,user_id,unlocked_at FROM unlocks WHERE capsule_id=$1::uuid AND user_id=$2::uuid
		ON CONFLICT DO NOTHING`, e.CapsuleID, e.UserID)
	return err
}

type GeoEntry struct {
	ID    string
	Point capsule.Point
}

func (p Postgres) GeoEntries(ctx context.Context, id string) ([]GeoEntry, error) {
	rows, err := p.DB.Query(ctx, `SELECT id::text,ST_Y(center::geometry),ST_X(center::geometry)
		FROM capsules WHERE sealed_at IS NOT NULL AND visibility='public' AND ($1::text='' OR id=NULLIF($1,'')::uuid)`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var entries []GeoEntry
	for rows.Next() {
		var entry GeoEntry
		if err := rows.Scan(&entry.ID, &entry.Point.Latitude, &entry.Point.Longitude); err != nil {
			return nil, err
		}
		entries = append(entries, entry)
	}
	return entries, rows.Err()
}
