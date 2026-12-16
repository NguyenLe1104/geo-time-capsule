package capsule

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

const VenueCapacity = 50

type JourneyStop struct {
	Center  Point  `json:"center"`
	RadiusM int    `json:"radius_m"`
	Message string `json:"message"`
}

type JourneyRequest struct {
	ID           string        `json:"id"`
	Kind         string        `json:"kind"`
	Title        string        `json:"title"`
	UnlockAt     time.Time     `json:"unlock_at"`
	RecipientIDs []string      `json:"recipient_ids"`
	Stops        []JourneyStop `json:"stops"`
}

type JourneySummary struct {
	CreatedAt time.Time  `json:"-"`
	ID        string     `json:"id"`
	Kind      string     `json:"kind"`
	Title     string     `json:"title"`
	UnlockAt  time.Time  `json:"unlock_at"`
	Steps     int        `json:"steps"`
	Claimed   int        `json:"claimed"`
	Found     int        `json:"found"`
	Opened    int        `json:"opened"`
	ExpiresAt *time.Time `json:"expires_at,omitempty"`
	Revoked   bool       `json:"revoked"`
}

func (s Service) CreateJourney(ctx context.Context, user string, req JourneyRequest, code string) error {
	req.UnlockAt = req.UnlockAt.UTC().Truncate(time.Microsecond)
	req.Title = strings.TrimSpace(req.Title)
	id, err := uuid.Parse(req.ID)
	if err != nil || id.String() != req.ID || id.Version() != 4 || id.Variant() != uuid.RFC4122 ||
		req.Title == "" || utf8.RuneCountInString(req.Title) > 80 || strings.ContainsRune(req.Title, 0) ||
		req.UnlockAt.IsZero() || req.UnlockAt.Year() < 1 || req.UnlockAt.Year() > 9999 || req.RecipientIDs == nil {
		return ErrInvalid
	}
	n, steps := len(req.RecipientIDs), len(req.Stops)
	var codeHash []byte
	if req.Kind != "venue" && code != "" {
		return ErrInvalid
	}
	switch req.Kind {
	case "venue":
		h, err := randomCodeHash(code)
		if err != nil || n != 0 || steps != 1 || strings.EqualFold(strings.TrimSpace(code), req.ID) {
			return ErrInvalid
		}
		codeHash = h[:]
	case "group":
		if n < 2 || n > 12 || steps != 1 {
			return ErrInvalid
		}
	case "trail":
		if n != 1 || steps < 2 || steps > 3 {
			return ErrInvalid
		}
	default:
		return ErrInvalid
	}
	req.RecipientIDs = slices.Clone(req.RecipientIDs)
	slices.Sort(req.RecipientIDs)
	for i, recipient := range req.RecipientIDs {
		if !ValidID(recipient) || (i > 0 && recipient == req.RecipientIDs[i-1]) {
			return ErrInvalid
		}
	}
	req.Stops = slices.Clone(req.Stops)
	for i, stop := range req.Stops {
		msg := strings.TrimSpace(stop.Message)
		if !stop.Center.Valid() || stop.RadiusM < 20 || stop.RadiusM > 500 || msg == "" || utf8.RuneCountInString(msg) > 1500 || strings.ContainsRune(msg, 0) {
			return ErrInvalid
		}
		req.Stops[i].Message = msg
	}
	data, err := json.Marshal(req)
	if err != nil {
		return ErrInvalid
	}
	return s.Repo.CreateJourney(ctx, user, req, sha256.Sum256(data), codeHash)
}

func (s Service) Journeys(ctx context.Context, user string, page *ListPage) ([]JourneySummary, error) {
	items, err := s.Repo.Journeys(ctx, user, page)
	if items == nil && err == nil {
		return []JourneySummary{}, nil
	}
	return items, err
}

func (s Service) RevokeJourney(ctx context.Context, user, id string) error {
	return s.Repo.RevokeJourney(ctx, user, id)
}
