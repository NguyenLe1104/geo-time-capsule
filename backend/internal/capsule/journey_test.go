package capsule

import (
	"context"
	"errors"
	"github.com/google/uuid"
	"strings"
	"testing"
	"time"
)

type journeyRepo struct {
	Repository
	request     JourneyRequest
	fingerprint [32]byte
	hash        []byte
}

func (f *journeyRepo) CreateJourney(_ context.Context, _ string, req JourneyRequest, hash [32]byte, code []byte) error {
	f.request = req
	f.fingerprint = hash
	f.hash = code
	return nil
}

func TestJourneyRules(t *testing.T) {
	id, user, other, code := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	point := JourneyStop{RadiusM: 20, Message: " test "}
	next := JourneyStop{RadiusM: 500, Center: Point{Latitude: 1}, Message: strings.Repeat("ế", 1500)}
	stop := []JourneyStop{point}
	group := []string{other, user}
	var dozen []string
	for range 12 {
		dozen = append(dozen, uuid.NewString())
	}
	for _, tc := range []struct {
		name, kind, code string
		ids              []string
		stops            []JourneyStop
		valid            bool
	}{
		{"group minimum", "group", "", group, stop, true},
		{"group maximum", "group", "", dozen, stop, true},
		{"too many", "group", "", append(dozen, user), stop, false},
		{"duplicate", "group", "", []string{other, other}, stop, false},
		{"unknown recipient", "group", "", []string{user, "?"}, stop, false},
		{"invalid mode", "public", "", group, stop, false},
		{"private code", "group", code, group, stop, false},
		{"two stops self", "trail", "", []string{user}, []JourneyStop{point, next}, true},
		{"trail too short", "trail", "", []string{user}, stop, false},
		{"trail too long", "trail", "", []string{user}, []JourneyStop{point, next, next, next}, false},
		{"venue", "venue", code, []string{}, stop, true},
		{"missing recipients array", "venue", code, nil, stop, false},
		{"reuses public identifier", "venue", id, []string{}, stop, false},
		{"venue targeted", "venue", code, group, stop, false},
		{"invalid code", "venue", "", []string{}, stop, false},
		{"invalid location", "group", "", group, []JourneyStop{{Center: Point{Latitude: 91}, RadiusM: 50, Message: "x"}}, false},
		{"radius", "group", "", group, []JourneyStop{{RadiusM: 19, Message: "x"}}, false},
		{"long message", "group", "", group, []JourneyStop{{RadiusM: 30, Message: strings.Repeat("ế", 1501)}}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &journeyRepo{}
			s := Service{Repo: repo}
			req := JourneyRequest{ID: id, Kind: tc.kind, RecipientIDs: tc.ids, Title: " trip ", UnlockAt: time.Now(), Stops: tc.stops}
			err := s.CreateJourney(t.Context(), user, req, tc.code)
			if !tc.valid {
				if !errors.Is(err, ErrInvalid) || repo.request.ID != "" {
					t.Fatal("invalid input reached storage")
				}
				return
			}
			if err != nil || repo.request.Title != "trip" || repo.request.Stops[0].Message != "test" || (len(repo.hash) == 32) != (tc.kind == "venue") {
				t.Fatalf("unexpected validation result %v", err)
			}
			hash := repo.fingerprint
			req.UnlockAt = req.UnlockAt.In(time.FixedZone("lab", 7*3600))
			if tc.name == "group minimum" {
				req.RecipientIDs = []string{user, other}
			}
			if s.CreateJourney(t.Context(), user, req, tc.code) != nil || repo.fingerprint != hash {
				t.Fatal("unstable retry fingerprint")
			}
		})
	}
}

type audioRepo struct {
	meetupRepo
	version string
}

func (a *audioRepo) MeetupRecording(_ context.Context, _, _ string, _ bool) (Attachment, error) {
	return Attachment{Version: a.version, Kind: MediaAudio}, nil
}

func TestRecordingMustBeValidatedOnce(t *testing.T) {
	r := &audioRepo{}
	s := Service{Repo: r, Objects: &fakeObjects{validateFn: func(context.Context, Attachment) (string, error) { return "", ErrMedia }}}
	note := MeetupNote{RadiusM: 20, Message: "a", Audio: true, AudioVersion: "untrusted"}
	if !errors.Is(s.SealMeetup(t.Context(), "a", "b", note), ErrMedia) || r.note.AudioVersion != "" {
		t.Fatal("invalid upload accepted")
	}
	r.version = "pinned"
	if s.SealMeetup(t.Context(), "a", "b", note) != nil || r.note.AudioVersion != "pinned" {
		t.Fatal("retry did not reuse the pinned version")
	}
}
