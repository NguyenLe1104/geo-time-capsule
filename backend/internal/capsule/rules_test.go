package capsule

import (
	"errors"
	"math"
	"strings"
	"testing"
	"time"
)

func TestCanUnlock(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	validPoint := Point{Latitude: 16.06, Longitude: 108.22}

	for _, tc := range []struct {
		name       string
		opensAt    time.Time
		observedAt time.Time
		point      Point
		distance   float64
		accuracy   float64
		expect     error
	}{
		{"at opening time and exact boundary", now, now, validPoint, 95, 5, nil},
		{"past opening time inside radius", now.Add(-time.Minute), now.Add(-30 * time.Second), validPoint, 20, 10, nil},
		{"future clock skew within 5s tolerance", now, now.Add(5 * time.Second), validPoint, 10, 5, nil},
		{"one instant before opening", now.Add(time.Nanosecond), now, validPoint, 0, 5, ErrEarly},
		{"accuracy overlaps boundary", now, now, validPoint, 96, 5, ErrOutside},
		{"stale report", now, now.Add(-31 * time.Second), validPoint, 0, 5, ErrLocation},
		{"future report", now, now.Add(6 * time.Second), validPoint, 0, 5, ErrLocation},
		{"no accuracy", now, now, validPoint, 0, 0, ErrLocation},
		{"negative accuracy", now, now, validPoint, 0, -1, ErrLocation},
		{"accuracy exceeds radius", now, now, validPoint, 0, 101, ErrLocation},
		{"nan accuracy", now, now, validPoint, 0, math.NaN(), ErrLocation},
		{"inf accuracy", now, now, validPoint, 0, math.Inf(1), ErrLocation},
		{"invalid point", now, now, Point{Latitude: 91, Longitude: 0}, 0, 5, ErrLocation},
	} {
		t.Run(tc.name, func(t *testing.T) {
			sample := Sample{Point: tc.point, AccuracyM: tc.accuracy, ObservedAt: tc.observedAt}
			if err := CanUnlock(now, tc.opensAt, tc.distance, 100, sample); !errors.Is(err, tc.expect) {
				t.Fatalf("got %v, want %v", err, tc.expect)
			}
		})
	}
}

func TestValidID(t *testing.T) {
	for _, tc := range []struct {
		name string
		id   string
		want bool
	}{
		{"valid lowercase uuid", "43369eb0-be53-432e-9ce1-cc8a5aba9f01", true},
		{"uppercase uuid rejected", "43369EB0-BE53-432E-9CE1-CC8A5ABA9F01", false},
		{"nil uuid rejected", "00000000-0000-0000-0000-000000000000", false},
		{"empty rejected", "", false},
		{"malformed rejected", "not-a-uuid", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := ValidID(tc.id); got != tc.want {
				t.Fatalf("ValidID(%q) = %v, want %v", tc.id, got, tc.want)
			}
		})
	}
}

func TestNormalizeHandle(t *testing.T) {
	for _, tc := range []struct {
		name   string
		raw    string
		want   string
		wantOK bool
	}{
		{"lowercase handle", "alice", "alice", true},
		{"normalizes uppercase", "Alice_01.vn-2", "alice_01.vn-2", true},
		{"max length 64", "a" + strings.Repeat("b", 63), "a" + strings.Repeat("b", 63), true},
		{"too long 65", "a" + strings.Repeat("b", 64), "", false},
		{"leading punctuation rejected", "_alice", "", false},
		{"spaces rejected", "alice bob", "", false},
		{"empty rejected", "", "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := NormalizeHandle(tc.raw)
			if ok != tc.wantOK || got != tc.want {
				t.Fatalf("NormalizeHandle(%q) = (%q, %v), want (%q, %v)", tc.raw, got, ok, tc.want, tc.wantOK)
			}
		})
	}
}

func TestPointValid(t *testing.T) {
	for _, tc := range []struct {
		name  string
		point Point
		want  bool
	}{
		{"origin", Point{Latitude: 0, Longitude: 0}, true},
		{"boundaries", Point{Latitude: -90, Longitude: 180}, true},
		{"latitude out of range", Point{Latitude: 90.001, Longitude: 0}, false},
		{"longitude out of range", Point{Latitude: 0, Longitude: -180.001}, false},
		{"nan latitude", Point{Latitude: math.NaN(), Longitude: 108}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.point.Valid(); got != tc.want {
				t.Fatalf("Point(%+v).Valid() = %v, want %v", tc.point, got, tc.want)
			}
		})
	}
}

func TestEventValid(t *testing.T) {
	validID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	validCapsule := "43369eb0-be53-432e-9ce1-cc8a5aba9f02"
	validUser := "43369eb0-be53-432e-9ce1-cc8a5aba9f03"

	for _, tc := range []struct {
		name  string
		event Event
		want  bool
	}{
		{"published event", Event{ID: validID, Kind: EventPublished, CapsuleID: validCapsule, Version: 1}, true},
		{"time_reached event", Event{ID: validID, Kind: EventTimeReached, CapsuleID: validCapsule, Version: 1}, true},
		{"unlocked event with user", Event{ID: validID, Kind: EventUnlocked, CapsuleID: validCapsule, UserID: validUser, Version: 1}, true},
		{"unlocked without user", Event{ID: validID, Kind: EventUnlocked, CapsuleID: validCapsule, Version: 1}, false},
		{"unknown kind", Event{ID: validID, Kind: "capsule.deleted", CapsuleID: validCapsule, Version: 1}, false},
		{"unsupported version", Event{ID: validID, Kind: EventPublished, CapsuleID: validCapsule, Version: 2}, false},
		{"invalid event id", Event{ID: "bad", Kind: EventPublished, CapsuleID: validCapsule, Version: 1}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.event.Valid(); got != tc.want {
				t.Fatalf("Event.Valid() = %v, want %v", got, tc.want)
			}
		})
	}
}
