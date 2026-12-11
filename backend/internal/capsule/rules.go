package capsule

import (
	"math"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
)

var handlePattern = regexp.MustCompile("^[a-z0-9][a-z0-9_.-]{0,63}$")

func (p Point) Valid() bool {
	return !math.IsNaN(p.Latitude) && !math.IsNaN(p.Longitude) &&
		math.Abs(p.Latitude) <= 90 && math.Abs(p.Longitude) <= 180
}

func ValidID(id string) bool {
	value, err := uuid.Parse(id)
	return err == nil && value != uuid.Nil && value.String() == id
}

func NormalizeHandle(raw string) (string, bool) {
	handle := strings.ToLower(raw)
	if !handlePattern.MatchString(handle) {
		return "", false
	}
	return handle, true
}

func (e Event) Valid() bool {
	if e.Version != 1 || !ValidID(e.ID) || !ValidID(e.CapsuleID) {
		return false
	}
	switch e.Kind {
	case EventPublished, EventTimeReached:
		return true
	case EventUnlocked:
		return ValidID(e.UserID)
	default:
		return false
	}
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
