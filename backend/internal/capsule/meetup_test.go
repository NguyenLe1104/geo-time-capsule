package capsule

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestMeetupState(t *testing.T) {
	start := time.Date(2026, 12, 14, 7, 0, 0, 0, time.UTC)
	end := start.Add(time.Hour)
	for _, tc := range []struct {
		want                                                     string
		at                                                       time.Time
		accepted, sealed, partnerSealed, visited, partnerVisited bool
	}{
		{"pending", start, false, false, false, false, false},
		{"sealing", start, true, false, true, false, false},
		{"scheduled", start.Add(-time.Second), true, true, true, false, false},
		{"ready", start, true, true, true, false, false},
		{"waiting", start, true, true, true, true, false},
		{"waiting", start, true, true, true, false, true},
		{"opened", start, true, true, true, true, true},
		{"opened", end.Add(time.Hour), true, true, true, true, true},
		{"expired", end, true, true, true, true, false},
		{"expired", end, false, false, false, false, false},
	} {
		t.Run(tc.want, func(t *testing.T) {
			m := Meetup{MeetupWindow: MeetupWindow{StartsAt: start, EndsAt: end},
				Sealed: tc.sealed, PartnerSealed: tc.partnerSealed, Visited: tc.visited, PartnerVisited: tc.partnerVisited}
			if got := m.StateAt(tc.at, tc.accepted); got != tc.want {
				t.Fatalf("state %q, want %q", got, tc.want)
			}
		})
	}
}

func TestMeetupVisitWindow(t *testing.T) {
	start := time.Date(2026, 12, 14, 7, 0, 0, 0, time.UTC)
	end := start.Add(time.Hour)
	window := MeetupWindow{StartsAt: start, EndsAt: end}
	before := start.Add(-time.Microsecond)
	last := end.Add(-time.Microsecond)
	for _, tc := range []struct {
		name               string
		now, observed      time.Time
		distance, accuracy float64
		want               error
	}{
		{"start and radius inclusive", start, start, 95, 5, nil},
		{"last instant", last, last, 0, 5, nil},
		{"before start", before, before, 0, 5, ErrEarly},
		{"end exclusive", end, last, 0, 5, ErrMeetupExpired},
		{"sample predates window", start, before, 0, 5, ErrLocation},
		{"sample after window", last, end, 0, 5, ErrLocation},
		{"stale", start.Add(31 * time.Second), start, 0, 5, ErrLocation},
		{"clock ahead", start, start.Add(6 * time.Second), 0, 5, ErrLocation},
		{"weak signal", start, start, 0, 101, ErrLocation},
		{"too far", start, start, 95.01, 5, ErrOutside},
	} {
		t.Run(tc.name, func(t *testing.T) {
			sample := Sample{ObservedAt: tc.observed, AccuracyM: tc.accuracy}
			if got := window.CanVisit(tc.now, tc.distance, 100, sample); !errors.Is(got, tc.want) {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

type meetupRepo struct {
	Repository
	note    MeetupNote
	created MeetupRequest
}

func (r *meetupRepo) CreateMeetup(_ context.Context, _ string, req MeetupRequest) error {
	r.created = req
	return nil
}

func TestCreateMeetup(t *testing.T) {
	const user = "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	const partner = "43369eb0-be53-432e-9ce1-cc8a5aba9f02"
	const id = "43369eb0-be53-432e-9ce1-cc8a5aba9f03"
	start := time.Date(2026, 12, 14, 15, 0, 0, 123, time.FixedZone("ICT", 7*3600))
	end := start.Add(time.Hour)
	for _, tc := range []struct {
		name, id, partner string
		start, end        time.Time
		want              error
	}{
		{"valid local offset", id, partner, start, end, nil},
		{"self", id, user, start, end, ErrInvalid},
		{"nonstandard UUID variant", "43369eb0-be53-432e-1ce1-cc8a5aba9f03", partner, start, end, ErrInvalid},
		{"missing start", id, partner, time.Time{}, end, ErrInvalid},
		{"empty at database precision", id, partner, start, start.Add(time.Nanosecond), ErrInvalid},
		{"end outside RFC3339 after conversion to UTC", id, partner, start,
			time.Date(9999, 12, 31, 23, 30, 0, 0, time.FixedZone("west", -3600)), ErrInvalid},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &meetupRepo{}
			service := Service{Repo: repo}
			req := MeetupRequest{ID: tc.id, PartnerID: tc.partner, MeetupWindow: MeetupWindow{StartsAt: tc.start, EndsAt: tc.end}}
			if err := service.CreateMeetup(t.Context(), user, req); !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
			if tc.want == nil && (repo.created.ID != id || repo.created.PartnerID != partner ||
				!repo.created.StartsAt.Equal(start.Truncate(time.Microsecond)) || !repo.created.EndsAt.Equal(end.Truncate(time.Microsecond))) {
				t.Fatal("wrong meetup saved")
			}
			if tc.want != nil && repo.created.ID != "" {
				t.Fatal("invalid meetup reached storage")
			}
		})
	}
}

func (r *meetupRepo) SealMeetup(_ context.Context, _, _ string, note MeetupNote) error {
	r.note = note
	return nil
}

func TestSealMeetupValidation(t *testing.T) {
	repo := &meetupRepo{}
	service := Service{Repo: repo}
	for _, tc := range []struct {
		name string
		note MeetupNote
		want error
	}{
		{"valid", MeetupNote{Message: "  Hẹn nhé  ", RadiusM: 20}, nil},
		{"empty", MeetupNote{Message: " \n ", RadiusM: 100}, ErrInvalid},
		{"too long", MeetupNote{Message: strings.Repeat("á", 4001), RadiusM: 100}, ErrInvalid},
		{"null byte", MeetupNote{Message: "abc\x00", RadiusM: 100}, ErrInvalid},
		{"radius", MeetupNote{Message: "abc", RadiusM: 501}, ErrInvalid},
		{"coordinate", MeetupNote{Message: "abc", RadiusM: 100, Center: Point{Latitude: 91}}, ErrInvalid},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := service.SealMeetup(t.Context(), "user", "id", tc.note); !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
		})
	}
	if repo.note.Message != "Hẹn nhé" {
		t.Fatal("only the valid, trimmed note should reach storage")
	}
}
