package store

import (
	"context"
	"errors"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/jackc/pgx/v5"
)

func (p Postgres) SetNotificationDevice(ctx context.Context, owner string, device capsule.NotificationDevice) error {
	if !device.NewCapsules && !device.DueCapsules {
		// The installation retains its token across account changes on the same device.
		_, err := p.DB.Exec(ctx, "DELETE FROM notification_devices WHERE token=$1", device.Token)
		return err
	}
	_, err := p.DB.Exec(ctx, `
		INSERT INTO notification_devices(token,user_id,new_capsules,due_capsules) VALUES($1,$2::uuid,$3,$4)
		ON CONFLICT(token) DO UPDATE SET
			registered_at=CASE WHEN notification_devices.user_id=excluded.user_id THEN notification_devices.registered_at ELSE excluded.registered_at END,
			user_id=excluded.user_id,new_capsules=excluded.new_capsules,due_capsules=excluded.due_capsules`,
		device.Token, owner, device.NewCapsules, device.DueCapsules)
	return err
}

func (p Postgres) QueueNotifications(ctx context.Context, event capsule.Event) error {
	if event.Kind != capsule.EventPublished && event.Kind != capsule.EventTimeReached {
		return nil
	}
	_, err := p.DB.Exec(ctx, `
		INSERT INTO notification_deliveries(event_id,device_id,user_id,capsule_id,kind,expires_at)
		SELECT $1::uuid,d.id,d.user_id,c.id,$3,$4::timestamptz+interval '24 hours'
		FROM capsules c JOIN notification_devices d ON d.user_id=c.recipient_id
		WHERE c.id=$2::uuid AND c.visibility='private' AND c.sealed_at IS NOT NULL AND c.removed_at IS NULL AND can_contact(c.owner_id,d.user_id)
			AND d.registered_at<=$4 AND $4::timestamptz>clock_timestamp()-interval '24 hours'
			AND (($3='capsule.published' AND d.new_capsules AND c.owner_id<>d.user_id)
				OR ($3='capsule.time_reached' AND d.due_capsules AND c.unlock_at>c.sealed_at))
		ON CONFLICT DO NOTHING`, event.ID, event.CapsuleID, event.Kind, event.OccurredAt)
	return err
}

func (p Postgres) DeliverNotification(ctx context.Context, deliver func(capsule.NotificationDelivery) (capsule.NotificationResult, error)) (bool, error) {
	tx, err := p.DB.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	var job capsule.NotificationDelivery
	var eventID, deviceID string
	var attempts int
	var allowed bool
	err = tx.QueryRow(ctx, `
		SELECT n.event_id::text,n.device_id::text,n.user_id::text,n.capsule_id::text,n.kind,
			coalesce(n.ticket,''),n.attempts,d.token,
			d.user_id=n.user_id AND (CASE WHEN n.kind='capsule.published' THEN d.new_capsules ELSE d.due_capsules END)
				AND EXISTS(SELECT 1 FROM visible_capsules(n.user_id) c WHERE c.id=n.capsule_id)
                AND NOT EXISTS(SELECT 1 FROM unlocks u WHERE u.capsule_id=n.capsule_id AND u.user_id=n.user_id)
		FROM notification_deliveries n JOIN notification_devices d ON d.id=n.device_id
		WHERE n.finished_at IS NULL AND n.available_at<=clock_timestamp() AND n.expires_at>clock_timestamp()
		ORDER BY n.available_at,n.event_id LIMIT 1 FOR UPDATE OF n,d SKIP LOCKED`).
		Scan(&eventID, &deviceID, &job.RecipientID, &job.CapsuleID, &job.Kind, &job.Ticket, &attempts, &job.Token, &allowed)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}

	result := capsule.NotificationResult{Done: true}
	if allowed {
		result, err = deliver(job)
	}
	if result.InvalidDevice {
		_, err = tx.Exec(ctx, "DELETE FROM notification_devices WHERE id=$1::uuid", deviceID)
	} else {
		var delay time.Duration
		ticket := job.Ticket
		finished := result.Done || (err != nil && attempts >= 7)
		switch {
		case err != nil:
			attempts++
			delay = 5 * time.Second * time.Duration(1<<attempts)
		case result.Ticket != "":
			ticket = result.Ticket
			attempts = 0
			delay = 15 * time.Minute
		default:
			delay = time.Minute
		}
		_, err = tx.Exec(ctx, `
			UPDATE notification_deliveries SET ticket=NULLIF($3,''),attempts=$4,
				available_at=clock_timestamp()+make_interval(secs=>$5),
				finished_at=CASE WHEN $6 THEN clock_timestamp() END
			WHERE event_id=$1::uuid AND device_id=$2::uuid`,
			eventID, deviceID, ticket, attempts, delay.Seconds(), finished)
	}
	if err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}

func (p Postgres) CleanNotificationDeliveries(ctx context.Context) error {
	_, err := p.DB.Exec(ctx, "DELETE FROM notification_deliveries WHERE expires_at<=clock_timestamp()")
	return err
}
