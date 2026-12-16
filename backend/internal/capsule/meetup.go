package capsule

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

type MeetupWindow struct {
	StartsAt time.Time `json:"starts_at"`
	EndsAt   time.Time `json:"ends_at"`
}

type MeetupRequest struct {
	MeetupWindow
	ID        string `json:"id"`
	PartnerID string `json:"partner_id"`
}

type MeetupNote struct {
	Center       Point
	RadiusM      int
	Message      string
	Audio        bool
	AudioVersion string
}

type Meetup struct {
	MeetupWindow
	ID              string `json:"id"`
	PartnerUsername string `json:"partner_username"`
	IsCreator       bool   `json:"is_creator"`
	State           string `json:"state"`
	Sealed          bool   `json:"sealed"`
	PartnerSealed   bool   `json:"partner_sealed"`
	Visited         bool   `json:"visited"`
	PartnerVisited  bool   `json:"partner_visited"`
}

type MeetupDetail struct {
	Meetup
	Center     *Point     `json:"center,omitempty"`
	RadiusM    int        `json:"radius_m,omitempty"`
	Message    string     `json:"message,omitempty"`
	MyMessage  string     `json:"my_message,omitempty"`
	OpenedAt   *time.Time `json:"opened_at,omitempty"`
	AudioURL   string     `json:"audio_url,omitempty"`
	MyAudioURL string     `json:"my_audio_url,omitempty"`
	Audio      Attachment `json:"-"`
	MyAudio    Attachment `json:"-"`
}

type MeetupMemory struct {
	MeetupID        string    `json:"meetup_id"`
	PartnerUsername string    `json:"partner_username"`
	OpenedAt        time.Time `json:"opened_at"`
}

// StateAt keeps the exchange open after the second visit, even past the deadline.
func (m Meetup) StateAt(now time.Time, accepted bool) string {
	switch {
	case m.Visited && m.PartnerVisited:
		return "opened"
	case !now.Before(m.EndsAt):
		return "expired"
	case !accepted:
		return "pending"
	case !m.Sealed || !m.PartnerSealed:
		return "sealing"
	case now.Before(m.StartsAt):
		return "scheduled"
	case m.Visited || m.PartnerVisited:
		return "waiting"
	default:
		return "ready"
	}
}

func (w MeetupWindow) CanVisit(now time.Time, distance float64, radius int, sample Sample) error {
	if !now.Before(w.EndsAt) {
		return ErrMeetupExpired
	}
	if err := CanUnlock(now, w.StartsAt, distance, radius, sample); err != nil {
		return err
	}
	if sample.ObservedAt.Before(w.StartsAt) || !sample.ObservedAt.Before(w.EndsAt) {
		return ErrLocation
	}
	return nil
}

func (s Service) CreateMeetup(ctx context.Context, user string, req MeetupRequest) error {
	// Every stored meetup must survive a round trip through PostgreSQL, JSON and the app's UUID parser.
	req.StartsAt = req.StartsAt.UTC().Truncate(time.Microsecond)
	req.EndsAt = req.EndsAt.UTC().Truncate(time.Microsecond)
	id, err := uuid.Parse(req.ID)
	if err != nil || id.String() != req.ID || id.Variant() != uuid.RFC4122 || id.Version() < 1 || id.Version() > 8 ||
		!ValidID(req.PartnerID) || user == req.PartnerID || req.StartsAt.IsZero() || req.EndsAt.IsZero() ||
		req.StartsAt.Year() < 1 || req.EndsAt.Year() > 9999 || !req.StartsAt.Before(req.EndsAt) {
		return ErrInvalid
	}
	return s.Repo.CreateMeetup(ctx, user, req)
}

func (s Service) Meetups(ctx context.Context, user string) ([]Meetup, error) {
	items, err := s.Repo.Meetups(ctx, user)
	if items == nil && err == nil {
		return []Meetup{}, nil
	}
	return items, err
}

func (s Service) Meetup(ctx context.Context, user, id string) (MeetupDetail, error) {
	d, err := s.Repo.Meetup(ctx, user, id)
	if err != nil || d.State != "opened" {
		return d, err
	}
	if d.Audio.Version != "" {
		d.AudioURL, err = s.Objects.Read(ctx, d.Audio)
		if err != nil {
			return MeetupDetail{}, err
		}
	}
	if d.MyAudio.Version != "" {
		d.MyAudioURL, err = s.Objects.Read(ctx, d.MyAudio)
		if err != nil {
			return MeetupDetail{}, err
		}
	}
	return d, nil
}

func (s Service) MeetupMemories(ctx context.Context, user string) ([]MeetupMemory, error) {
	items, err := s.Repo.MeetupMemories(ctx, user)
	if items == nil && err == nil {
		return []MeetupMemory{}, nil
	}
	return items, err
}

func (s Service) UploadMeetupAudio(ctx context.Context, user, id, kind string) (Upload, error) {
	if kind != MediaAudio {
		return Upload{}, ErrInvalid
	}
	a, err := s.Repo.MeetupRecording(ctx, user, id, true)
	if err != nil {
		return Upload{}, err
	}
	return s.Objects.Upload(ctx, a)
}

func (s Service) AcceptMeetup(ctx context.Context, user, id string) error {
	return s.Repo.AcceptMeetup(ctx, user, id)
}

func (s Service) SealMeetup(ctx context.Context, user, id string, note MeetupNote) error {
	note.Message = strings.TrimSpace(note.Message)
	if !note.Center.Valid() || note.RadiusM < 20 || note.RadiusM > 500 ||
		note.Message == "" || utf8.RuneCountInString(note.Message) > 4000 || strings.ContainsRune(note.Message, 0) {
		return ErrInvalid
	}
	note.AudioVersion = ""
	if note.Audio {
		a, err := s.Repo.MeetupRecording(ctx, user, id, false)
		if err != nil {
			return err
		}
		note.AudioVersion = a.Version
		if a.Version == "" {
			note.AudioVersion, err = s.Objects.Validate(ctx, a)
			if err != nil {
				return err
			}
			if note.AudioVersion == "" {
				return ErrMedia
			}
		}
	}
	return s.Repo.SealMeetup(ctx, user, id, note)
}

func (s Service) VisitMeetup(ctx context.Context, user, id string, sample Sample) error {
	if !sample.Point.Valid() {
		return ErrLocation
	}
	return s.Repo.VisitMeetup(ctx, user, id, sample)
}
