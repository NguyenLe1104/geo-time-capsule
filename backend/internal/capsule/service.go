package capsule

import (
	"context"
	"strings"

	"github.com/google/uuid"
)

type Service struct {
	Repo    Repository
	Objects ObjectStorage
	Geo     GeoIndex
}

func (s Service) Account(ctx context.Context, issuer, subject, username string) (User, error) {
	handle, ok := NormalizeHandle(username)
	if !ok || strings.TrimSpace(issuer) == "" || strings.TrimSpace(subject) == "" {
		return User{}, ErrInvalid
	}
	return s.Repo.Account(ctx, issuer, subject, handle)
}

func (s Service) Recipient(ctx context.Context, username string) (User, error) {
	handle, ok := NormalizeHandle(username)
	if !ok {
		return User{}, ErrInvalid
	}
	return s.Repo.Recipient(ctx, handle)
}

func (s Service) Create(ctx context.Context, user string, d Draft) (string, error) {
	d, err := prepareDraft(d)
	if err != nil {
		return "", err
	}
	return d.ID, s.Repo.SaveDraft(ctx, user, d)
}

func prepareDraft(d Draft) (Draft, error) {
	d.Title, d.Message = strings.TrimSpace(d.Title), strings.TrimSpace(d.Message)
	if d.ID == "" {
		d.ID = uuid.NewString()
	}
	if !ValidID(d.ID) || len([]rune(d.Title)) < 1 || len([]rune(d.Title)) > 100 ||
		len([]rune(d.Message)) > 4000 || !d.Center.Valid() || d.RadiusM < 20 || d.RadiusM > 500 ||
		d.UnlockAt.IsZero() || (d.DiscoveryMode != DiscoveryPin && d.DiscoveryMode != DiscoveryRadar) ||
		(d.Visibility != VisibilityPublic && d.Visibility != VisibilityPrivate) ||
		(d.Visibility == VisibilityPrivate && !ValidID(d.RecipientID)) ||
		(d.Visibility == VisibilityPublic && d.RecipientID != "") {
		return Draft{}, ErrInvalid
	}
	return d, nil
}

func (s Service) Upload(ctx context.Context, user, id, kind string) (Upload, error) {
	if kind != MediaPhoto && kind != MediaAudio {
		return Upload{}, ErrInvalid
	}
	a, err := s.Repo.Attachment(ctx, user, id, kind)
	if err != nil {
		return Upload{}, err
	}
	return s.Objects.Upload(ctx, a)
}

func (s Service) Publish(ctx context.Context, user, id string) error {
	return s.publish(ctx, user, id, "")
}

func (s Service) publish(ctx context.Context, user, id, recipient string) error {
	media, sealed, err := s.Repo.DraftAttachments(ctx, user, id)
	if err != nil {
		return err
	}
	if sealed {
		if recipient == "" {
			return nil
		}
		return s.Repo.Publish(ctx, user, id, recipient, nil)
	}
	for i := range media {
		media[i].Version, err = s.Objects.Validate(ctx, media[i])
		if err != nil {
			return err
		}
	}
	return s.Repo.Publish(ctx, user, id, recipient, media)
}

func (s Service) Nearby(ctx context.Context, user string, point Point) ([]Card, error) {
	if !point.Valid() {
		return nil, ErrInvalid
	}
	var candidates []string
	if s.Geo != nil {
		// A nil candidate list requests the complete PostGIS path.
		candidates, _ = s.Geo.Candidates(ctx, point)
	}
	cards, err := s.Repo.Nearby(ctx, user, point, candidates)
	if err != nil {
		return nil, err
	}
	if cards == nil {
		return []Card{}, nil
	}
	return cards, nil
}

func (s Service) Radar(ctx context.Context, user, id string, p Point) (Radar, error) {
	if !p.Valid() {
		return Radar{}, ErrInvalid
	}
	return s.Repo.Radar(ctx, user, id, p)
}

func (s Service) Unlock(ctx context.Context, user, id string, sample Sample) (Unlock, error) {
	return s.Repo.Unlock(ctx, user, id, sample, CanUnlock)
}

func (s Service) Content(ctx context.Context, user, id string) (Content, error) {
	body, attachments, err := s.Repo.Content(ctx, user, id)
	if err != nil {
		return body, err
	}
	for _, attachment := range attachments {
		url, err := s.Objects.Read(ctx, attachment)
		if err != nil {
			return Content{}, err
		}
		if attachment.Kind == MediaPhoto {
			body.Photo = url
		} else {
			body.Audio = url
		}
	}
	return body, nil
}

func (s Service) Opening(ctx context.Context, user, id string) (InboxItem, error) {
	if !ValidID(id) {
		return InboxItem{}, ErrInvalid
	}
	return s.Repo.Opening(ctx, user, id)
}

func (s Service) Inbox(ctx context.Context, user string, page *ListPage) ([]InboxItem, error) {
	items, err := s.Repo.Inbox(ctx, user, page)
	if err != nil {
		return nil, err
	}
	if items == nil {
		return []InboxItem{}, nil
	}
	return items, nil
}

func (s Service) Passport(ctx context.Context, user string, cursor *Unlock) ([]Entry, error) {
	if cursor != nil && (cursor.UnlockedAt.IsZero() || !ValidID(cursor.CapsuleID)) {
		return nil, ErrInvalid
	}
	entries, err := s.Repo.Passport(ctx, user, cursor)
	if err != nil {
		return nil, err
	}
	if entries == nil {
		return []Entry{}, nil
	}
	return entries, nil
}
