package capsule

import (
	"errors"
	"testing"
	"time"
)

func TestCanUnlock(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		name       string
		opensAt    time.Time
		observedAt time.Time
		distance   float64
		accuracy   float64
		expect     error
	}{
		{"at opening time and exact boundary", now, now, 95, 5, nil},
		{"one instant before opening", now.Add(time.Nanosecond), now, 0, 5, ErrEarly},
		{"accuracy overlaps boundary", now, now, 96, 5, ErrOutside},
		{"stale report", now, now.Add(-31 * time.Second), 0, 5, ErrLocation},
		{"future report", now, now.Add(6 * time.Second), 0, 5, ErrLocation},
		{"no accuracy", now, now, 0, 0, ErrLocation},
	} {
		t.Run(tc.name, func(t *testing.T) {
			sample := Sample{Point: Point{Latitude: 16.06, Longitude: 108.22}, AccuracyM: tc.accuracy, ObservedAt: tc.observedAt}
			if err := CanUnlock(now, tc.opensAt, tc.distance, 100, sample); !errors.Is(err, tc.expect) {
				t.Fatalf("got %v, want %v", err, tc.expect)
			}
		})
	}
}
