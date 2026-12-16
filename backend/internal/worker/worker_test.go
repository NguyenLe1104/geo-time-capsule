package worker

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"geotimecapsule/internal/capsule"
)

type fakeStore struct {
	Store
	timetableFn       func(ctx context.Context, id string) (time.Time, error)
	markDueFn         func(ctx context.Context, id string) ([]float64, error)
	projectPassportFn func(ctx context.Context, event capsule.Event) error
	geoEntriesFn      func(ctx context.Context, id string) ([]capsule.GeoEntry, error)
}

func (f *fakeStore) Relay(context.Context, func(capsule.Event) error) (bool, error) {
	return false, nil
}
func (f *fakeStore) Oldest(context.Context) (float64, error) { return 0, nil }

func (f *fakeStore) Timetable(ctx context.Context, id string) (time.Time, error) {
	return f.timetableFn(ctx, id)
}

func (f *fakeStore) MarkDue(ctx context.Context, id string) ([]float64, error) {
	return f.markDueFn(ctx, id)
}

func (f *fakeStore) ProjectPassport(ctx context.Context, event capsule.Event) error {
	return f.projectPassportFn(ctx, event)
}

func (f *fakeStore) GeoEntries(ctx context.Context, id string) ([]capsule.GeoEntry, error) {
	return f.geoEntriesFn(ctx, id)
}

type fakeGeoCache struct {
	added []capsule.GeoEntry
}

func (f *fakeGeoCache) Add(_ context.Context, entries []capsule.GeoEntry) error {
	f.added = append(f.added, entries...)
	return nil
}

func (f *fakeGeoCache) Rebuild(context.Context, []capsule.GeoEntry) error { return nil }

type fakeScheduler struct {
	scheduledID string
	scheduledAt time.Time
}

func (f *fakeScheduler) ScheduleDue(_ context.Context, capsuleID string, at time.Time) error {
	f.scheduledID = capsuleID
	f.scheduledAt = at
	return nil
}

func TestRoundUpSecond(t *testing.T) {
	base := time.Date(2026, 6, 1, 12, 0, 10, 0, time.UTC)
	for _, tc := range []struct {
		name string
		in   time.Time
		want time.Time
	}{
		{"exact second stays unchanged", base, base},
		{"one nanosecond past rounds up", base.Add(time.Nanosecond), base.Add(time.Second)},
		{"half second rounds up", base.Add(500 * time.Millisecond), base.Add(time.Second)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := roundUpSecond(tc.in); !got.Equal(tc.want) {
				t.Fatalf("roundUpSecond(%v) = %v, want %v", tc.in, got, tc.want)
			}
		})
	}
}

func TestTimerSkipsDeletedCapsuleAndRetriesTransientFailure(t *testing.T) {
	ctx := t.Context()
	scheduler := &fakeScheduler{}
	unlockAt := time.Date(2026, 6, 1, 12, 0, 10, 0, time.UTC)
	unavailable := errors.New("database unavailable")
	w := Worker{Store: &fakeStore{
		timetableFn: func(_ context.Context, id string) (time.Time, error) {
			switch id {
			case "deleted":
				return time.Time{}, fmt.Errorf("lookup timetable: %w", capsule.ErrMissing)
			case "later":
				return unlockAt, nil
			default:
				return time.Time{}, unavailable
			}
		},
	}}
	handle := func(id string) error {
		return w.handleTimerEvent(ctx, scheduler, capsule.Event{Kind: capsule.EventPublished, CapsuleID: id})
	}
	for range 2 {
		if err := handle("deleted"); err != nil || scheduler.scheduledID != "" {
			t.Fatalf("deleted event: err=%v scheduled=%q", err, scheduler.scheduledID)
		}
	}
	if err := handle("later"); err != nil || scheduler.scheduledID != "later" || !scheduler.scheduledAt.Equal(unlockAt) {
		t.Fatalf("next event: err=%v scheduled=%+v", err, scheduler)
	}
	if err := handle("retry"); !errors.Is(err, unavailable) || scheduler.scheduledID != "later" {
		t.Fatalf("transient failure: err=%v scheduled=%q", err, scheduler.scheduledID)
	}
}

func TestWorkerEventHandlers(t *testing.T) {
	ctx := t.Context()
	capsuleID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	userID := "43369eb0-be53-432e-9ce1-cc8a5aba9f02"
	unlockAt := time.Date(2026, 6, 1, 12, 0, 10, 250_000_000, time.UTC)

	var projected capsule.Event
	geo := &fakeGeoCache{}
	scheduler := &fakeScheduler{}
	w := Worker{
		Store: &fakeStore{
			geoEntriesFn: func(_ context.Context, id string) ([]capsule.GeoEntry, error) {
				return []capsule.GeoEntry{{ID: id, Point: capsule.Point{Latitude: 16.06, Longitude: 108.22}}}, nil
			},
			timetableFn: func(_ context.Context, _ string) (time.Time, error) {
				return unlockAt, nil
			},
			projectPassportFn: func(_ context.Context, event capsule.Event) error {
				projected = event
				return nil
			},
			markDueFn: func(_ context.Context, _ string) ([]float64, error) {
				return []float64{0.2, 1.5}, nil
			},
		},
		Geo: geo,
	}

	// Non-matching event kinds are safely ignored.
	if err := w.handleGeoEvent(ctx, capsule.Event{Kind: capsule.EventUnlocked, CapsuleID: capsuleID}); err != nil || len(geo.added) != 0 {
		t.Fatalf("geo handler should ignore unlocked event: err=%v added=%d", err, len(geo.added))
	}
	if err := w.handleGeoEvent(ctx, capsule.Event{Kind: capsule.EventPublished, CapsuleID: capsuleID}); err != nil || len(geo.added) != 1 {
		t.Fatalf("geo handler failed: err=%v added=%+v", err, geo.added)
	}

	if err := w.handleTimerEvent(ctx, scheduler, capsule.Event{Kind: capsule.EventPublished, CapsuleID: capsuleID}); err != nil {
		t.Fatalf("timer handler err = %v", err)
	}
	wantScheduled := time.Date(2026, 6, 1, 12, 0, 11, 0, time.UTC)
	if scheduler.scheduledID != capsuleID || !scheduler.scheduledAt.Equal(wantScheduled) {
		t.Fatalf("scheduled = (%q, %v), want (%q, %v)", scheduler.scheduledID, scheduler.scheduledAt, capsuleID, wantScheduled)
	}

	unlocked := capsule.Event{Kind: capsule.EventUnlocked, CapsuleID: capsuleID, UserID: userID}
	if err := w.handlePassportEvent(ctx, unlocked); err != nil || projected != unlocked {
		t.Fatalf("passport handler: err=%v projected=%+v", err, projected)
	}

	if err := w.markDue(ctx, capsuleID); err != nil {
		t.Fatalf("markDue err = %v", err)
	}
}
