package capsule

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
)

var (
	ErrMissing  = errors.New("not_found")
	ErrInvalid  = errors.New("invalid_request")
	ErrConflict = errors.New("conflict")
	ErrEarly    = errors.New("too_early")
	ErrOutside  = errors.New("outside_radius")
	ErrLocation = errors.New("invalid_location")
	ErrLocked   = errors.New("locked")
	ErrMedia    = errors.New("invalid_media")
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
}

type Point struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

func (p Point) Valid() bool {
	return !math.IsNaN(p.Latitude) && !math.IsNaN(p.Longitude) &&
		math.Abs(p.Latitude) <= 90 && math.Abs(p.Longitude) <= 180
}

type Sample struct {
	Point
	AccuracyM  float64   `json:"accuracy_m"`
	ObservedAt time.Time `json:"observed_at"`
}

type Draft struct {
	ID            string    `json:"id"`
	Title         string    `json:"title"`
	Message       string    `json:"message"`
	Visibility    string    `json:"visibility"`
	RecipientID   string    `json:"recipient_id,omitempty"`
	DiscoveryMode string    `json:"discovery_mode"`
	Center        Point     `json:"center"`
	RadiusM       int       `json:"radius_m"`
	UnlockAt      time.Time `json:"unlock_at"`
}

type Card struct {
	ID            string    `json:"id"`
	Title         string    `json:"title"`
	Visibility    string    `json:"visibility"`
	DiscoveryMode string    `json:"discovery_mode"`
	RadiusM       int       `json:"radius_m"`
	UnlockAt      time.Time `json:"unlock_at"`
	Center        *Point    `json:"center,omitempty"`
	DistanceM     int       `json:"distance_m"`
}

type Radar struct {
	Bearing   int `json:"bearing"`
	DistanceM int `json:"distance_m"`
}

type Unlock struct {
	CapsuleID  string    `json:"capsule_id"`
	UnlockedAt time.Time `json:"unlocked_at"`
}

type Attachment struct {
	ID      string
	Kind    string
	Key     string
	Version string
}

type Upload struct {
	URL    string            `json:"url"`
	Fields map[string]string `json:"fields"`
}

type Content struct {
	Title   string `json:"title"`
	Message string `json:"message"`
	Photo   string `json:"photo_url,omitempty"`
	Audio   string `json:"audio_url,omitempty"`
}

type Entry struct {
	Unlock
	Title string `json:"title"`
}

type Event struct {
	ID         string    `json:"event_id"`
	Kind       string    `json:"type"`
	CapsuleID  string    `json:"capsule_id"`
	UserID     string    `json:"user_id,omitempty"`
	OccurredAt time.Time `json:"occurred_at"`
	Version    int       `json:"version"`
}

type Repository interface {
	SaveDraft(context.Context, string, Draft) error
	Attachment(context.Context, string, string, string) (Attachment, error)
	DraftAttachments(context.Context, string, string) ([]Attachment, bool, error)
	Publish(context.Context, string, string, []Attachment) error
	Nearby(context.Context, string, Point, []string) ([]Card, error)
	Radar(context.Context, string, string, Point) (Radar, error)
	Unlock(context.Context, string, string, Sample, func(time.Time, time.Time, float64, int, Sample) error) (Unlock, error)
	Content(context.Context, string, string) (Content, []Attachment, error)
	Passport(context.Context, string, *Unlock) ([]Entry, error)
}

type ObjectStorage interface {
	Upload(context.Context, Attachment) (Upload, error)
	Validate(context.Context, Attachment) (string, error)
	Read(context.Context, Attachment) (string, error)
}

type GeoIndex interface {
	Candidates(context.Context, Point) ([]string, error)
}

type Service struct {
	Repo    Repository
	Objects ObjectStorage
	Geo     GeoIndex
}

func (s Service) Create(ctx context.Context, user string, d Draft) (string, error) {
	d.Title, d.Message = strings.TrimSpace(d.Title), strings.TrimSpace(d.Message)
	if d.ID == "" {
		d.ID = uuid.NewString()
	}
	if !ValidID(d.ID) || len([]rune(d.Title)) < 1 || len([]rune(d.Title)) > 100 ||
		len([]rune(d.Message)) > 4000 || !d.Center.Valid() || d.RadiusM < 20 || d.RadiusM > 500 ||
		d.UnlockAt.IsZero() || (d.DiscoveryMode != "pin" && d.DiscoveryMode != "radar") ||
		(d.Visibility != "public" && d.Visibility != "private") ||
		(d.Visibility == "private" && !ValidID(d.RecipientID)) ||
		(d.Visibility == "public" && d.RecipientID != "") {
		return "", ErrInvalid
	}
	return d.ID, s.Repo.SaveDraft(ctx, user, d)
}

func ValidID(id string) bool {
	value, err := uuid.Parse(id)
	return err == nil && value != uuid.Nil && value.String() == id
}

func (s Service) Upload(ctx context.Context, user, id, kind string) (Upload, error) {
	if kind != "photo" && kind != "audio" {
		return Upload{}, ErrInvalid
	}
	a, err := s.Repo.Attachment(ctx, user, id, kind)
	if err != nil {
		return Upload{}, err
	}
	return s.Objects.Upload(ctx, a)
}

func (s Service) Publish(ctx context.Context, user, id string) error {
	media, sealed, err := s.Repo.DraftAttachments(ctx, user, id)
	if err != nil || sealed {
		return err
	}
	for i := range media {
		media[i].Version, err = s.Objects.Validate(ctx, media[i])
		if err != nil {
			return err
		}
	}
	return s.Repo.Publish(ctx, user, id, media)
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
	return s.Repo.Nearby(ctx, user, point, candidates)
}

func (s Service) Radar(ctx context.Context, user, id string, p Point) (Radar, error) {
	if !p.Valid() {
		return Radar{}, ErrInvalid
	}
	return s.Repo.Radar(ctx, user, id, p)
}

func CanUnlock(now, unlockAt time.Time, distance float64, radius int, sample Sample) error {
	if now.Before(unlockAt) {
		return ErrEarly
	}
	if !sample.Point.Valid() || math.IsNaN(sample.AccuracyM) || math.IsInf(sample.AccuracyM, 0) ||
		sample.AccuracyM <= 0 || sample.AccuracyM > float64(radius) ||
		sample.ObservedAt.Before(now.Add(-30*time.Second)) || sample.ObservedAt.After(now.Add(5*time.Second)) {
		return ErrLocation
	}
	if distance+sample.AccuracyM > float64(radius) {
		return ErrOutside
	}
	return nil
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
		if attachment.Kind == "photo" {
			body.Photo = url
		} else {
			body.Audio = url
		}
	}
	return body, nil
}
