package capsule

import (
	"context"
	"time"
)

type Repository interface {
	Account(ctx context.Context, issuer, subject, username string) (User, error)
	Recipient(ctx context.Context, username string) (User, error)
	SaveDraft(ctx context.Context, owner string, draft Draft) error
	Attachment(ctx context.Context, owner, id, kind string) (Attachment, error)
	DraftAttachments(ctx context.Context, owner, id string) ([]Attachment, bool, error)
	Publish(ctx context.Context, owner, id string, validated []Attachment) error
	Nearby(ctx context.Context, user string, point Point, candidates []string) ([]Card, error)
	Radar(ctx context.Context, user, id string, point Point) (Radar, error)
	Unlock(ctx context.Context, user, id string, sample Sample, check func(time.Time, time.Time, float64, int, Sample) error) (Unlock, error)
	Content(ctx context.Context, user, id string) (Content, []Attachment, error)
	Inbox(ctx context.Context, user string) ([]InboxItem, error)
	Passport(ctx context.Context, user string, cursor *Unlock) ([]Entry, error)
}

type ObjectStorage interface {
	Upload(ctx context.Context, attachment Attachment) (Upload, error)
	Validate(ctx context.Context, attachment Attachment) (string, error)
	Read(ctx context.Context, attachment Attachment) (string, error)
}

type GeoIndex interface {
	Candidates(ctx context.Context, point Point) ([]string, error)
}
