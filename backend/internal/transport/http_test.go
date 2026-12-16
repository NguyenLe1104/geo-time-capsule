package transport

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"geotimecapsule/internal/capsule"
)

type stubVerifier struct {
	verifyFn func(ctx context.Context, rawToken string) (Identity, error)
}

func (s stubVerifier) Verify(ctx context.Context, rawToken string) (Identity, error) {
	return s.verifyFn(ctx, rawToken)
}

type stubReadiness struct {
	err error
}

func (s stubReadiness) Ready(_ context.Context) error { return s.err }

type stubRepo struct {
	capsule.Repository
	accountFn   func(ctx context.Context, issuer, subject, username string) (capsule.User, error)
	recipientFn func(ctx context.Context, username string) (capsule.User, error)
	saveDraftFn func(ctx context.Context, owner string, draft capsule.Draft) error
	unlockFn    func(ctx context.Context, user, id string, sample capsule.Sample, check func(time.Time, time.Time, float64, int, capsule.Sample) error) (capsule.Unlock, error)
	contentFn   func(ctx context.Context, user, id string) (capsule.Content, []capsule.Attachment, error)
	inboxFn     func(ctx context.Context, user string) ([]capsule.InboxItem, error)
	passportFn  func(ctx context.Context, user string, cursor *capsule.Unlock) ([]capsule.Entry, error)
}

func (s *stubRepo) Account(ctx context.Context, issuer, subject, username string) (capsule.User, error) {
	if s.accountFn != nil {
		return s.accountFn(ctx, issuer, subject, username)
	}
	return capsule.User{ID: "43369eb0-be53-432e-9ce1-cc8a5aba9f01", Username: username}, nil
}

func (s *stubRepo) Recipient(ctx context.Context, username string) (capsule.User, error) {
	return s.recipientFn(ctx, username)
}

func (s *stubRepo) SaveDraft(ctx context.Context, owner string, draft capsule.Draft) error {
	if s.saveDraftFn != nil {
		return s.saveDraftFn(ctx, owner, draft)
	}
	return nil
}

func (s *stubRepo) Attachment(context.Context, string, string, string) (capsule.Attachment, error) {
	return capsule.Attachment{}, nil
}

func (s *stubRepo) DraftAttachments(context.Context, string, string) ([]capsule.Attachment, bool, error) {
	return nil, false, nil
}

func (s *stubRepo) Publish(context.Context, string, string, string, []capsule.Attachment) error {
	return nil
}

func (s *stubRepo) Nearby(context.Context, string, capsule.Point, []string) ([]capsule.Card, error) {
	return []capsule.Card{}, nil
}

func (s *stubRepo) Radar(context.Context, string, string, capsule.Point) (capsule.Radar, error) {
	return capsule.Radar{}, nil
}

func (s *stubRepo) Unlock(ctx context.Context, user, id string, sample capsule.Sample, check func(time.Time, time.Time, float64, int, capsule.Sample) error) (capsule.Unlock, error) {
	return s.unlockFn(ctx, user, id, sample, check)
}

func (s *stubRepo) Content(ctx context.Context, user, id string) (capsule.Content, []capsule.Attachment, error) {
	return s.contentFn(ctx, user, id)
}

func (s *stubRepo) Inbox(ctx context.Context, user string, _ *capsule.ListPage) ([]capsule.InboxItem, error) {
	return s.inboxFn(ctx, user)
}

func (s *stubRepo) Passport(ctx context.Context, user string, cursor *capsule.Unlock) ([]capsule.Entry, error) {
	if s.passportFn != nil {
		return s.passportFn(ctx, user, cursor)
	}
	return []capsule.Entry{}, nil
}

func newTestAPI(repo *stubRepo, readiness ReadinessChecker) API {
	return API{
		UseCases: capsule.Service{Repo: repo},
		Verifier: stubVerifier{
			verifyFn: func(_ context.Context, rawToken string) (Identity, error) {
				if rawToken != "valid-token" {
					return Identity{}, errors.New("bad token")
				}
				return Identity{Issuer: "https://issuer.test", Subject: "sub-alice", Username: "Alice"}, nil
			},
		},
		Readiness: readiness,
	}
}

func doRequest(t *testing.T, h http.Handler, method, target, token, body string) *httptest.ResponseRecorder {
	t.Helper()
	var payload *bytes.Reader
	if body != "" {
		payload = bytes.NewReader([]byte(body))
	} else {
		payload = bytes.NewReader(nil)
	}
	req := httptest.NewRequestWithContext(t.Context(), method, target, payload)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestHealthEndpoints(t *testing.T) {
	h := newTestAPI(&stubRepo{}, stubReadiness{}).Handler()

	rec := doRequest(t, h, http.MethodGet, "/livez", "", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("/livez status = %d, want 200", rec.Code)
	}
	if rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("missing security headers: %+v", rec.Header())
	}

	rec = doRequest(t, h, http.MethodGet, "/readyz", "", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("/readyz ready status = %d, want 200", rec.Code)
	}

	unready := newTestAPI(&stubRepo{}, stubReadiness{err: errors.New("db down")}).Handler()
	rec = doRequest(t, unready, http.MethodGet, "/readyz", "", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("/readyz down status = %d, want 503", rec.Code)
	}
}

func TestAuthMiddleware(t *testing.T) {
	h := newTestAPI(&stubRepo{}, stubReadiness{}).Handler()

	for _, tc := range []struct {
		name   string
		header string
		want   int
	}{
		{"missing authorization", "", http.StatusUnauthorized},
		{"wrong scheme", "Basic abc", http.StatusUnauthorized},
		{"oversized bearer token", "Bearer " + strings.Repeat("a", 8193), http.StatusUnauthorized},
		{"rejected token", "Bearer wrong", http.StatusUnauthorized},
		{"valid token", "Bearer valid-token", http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/v1/me", nil)
			if tc.header != "" {
				req.Header.Set("Authorization", tc.header)
			}
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d (body=%s)", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestCreateDraftValidation(t *testing.T) {
	h := newTestAPI(&stubRepo{}, stubReadiness{}).Handler()
	unlockAt := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC).Format(time.RFC3339)

	for _, tc := range []struct {
		name string
		body string
		want int
	}{
		{
			name: "valid draft at origin coordinates",
			body: `{"title":"Zero","message":"Hi","visibility":"public","discovery_mode":"pin","center":{"latitude":0,"longitude":0},"radius_m":100,"unlock_at":"` + unlockAt + `"}`,
			want: http.StatusCreated,
		},
		{
			name: "missing center coordinates rejected",
			body: `{"title":"Zero","message":"Hi","visibility":"public","discovery_mode":"pin","center":{},"radius_m":100,"unlock_at":"` + unlockAt + `"}`,
			want: http.StatusBadRequest,
		},
		{
			name: "unknown field rejected",
			body: `{"title":"Zero","message":"Hi","visibility":"public","discovery_mode":"pin","center":{"latitude":16,"longitude":108},"radius_m":100,"unlock_at":"` + unlockAt + `","extra":1}`,
			want: http.StatusBadRequest,
		},
		{
			name: "trailing json token rejected",
			body: `{"title":"Zero","message":"Hi","visibility":"public","discovery_mode":"pin","center":{"latitude":16,"longitude":108},"radius_m":100,"unlock_at":"` + unlockAt + `"}{}`,
			want: http.StatusBadRequest,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := doRequest(t, h, http.MethodPost, "/v1/capsules", "valid-token", tc.body)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d (body=%s)", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestErrorMappingAndPrivacy(t *testing.T) {
	validID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"

	t.Run("invalid path uuid returns 404 not_found", func(t *testing.T) {
		h := newTestAPI(&stubRepo{}, stubReadiness{}).Handler()
		rec := doRequest(t, h, http.MethodGet, "/v1/capsules/not-a-uuid/content", "valid-token", "")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status = %d, want 404", rec.Code)
		}
	})

	for _, tc := range []struct {
		name       string
		err        error
		wantStatus int
		wantCode   string
	}{
		{"missing/unauthorized recipient", capsule.ErrMissing, http.StatusNotFound, "not_found"},
		{"invalid request", capsule.ErrInvalid, http.StatusBadRequest, "invalid_request"},
		{"conflict", capsule.ErrConflict, http.StatusConflict, "conflict"},
		{"locked", capsule.ErrLocked, http.StatusForbidden, "locked"},
		{"too early", capsule.ErrEarly, http.StatusConflict, "too_early"},
		{"outside radius", capsule.ErrOutside, http.StatusUnprocessableEntity, "outside_radius"},
		{"invalid location", capsule.ErrLocation, http.StatusUnprocessableEntity, "invalid_location"},
		{"invalid media", capsule.ErrMedia, http.StatusUnprocessableEntity, "invalid_media"},
		{"unexpected internal error is redacted", errors.New("secret sql error"), http.StatusInternalServerError, "internal_error"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &stubRepo{
				contentFn: func(_ context.Context, _, _ string) (capsule.Content, []capsule.Attachment, error) {
					return capsule.Content{}, nil, tc.err
				},
			}
			h := newTestAPI(repo, stubReadiness{}).Handler()
			rec := doRequest(t, h, http.MethodGet, "/v1/capsules/"+validID+"/content", "valid-token", "")
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tc.wantStatus)
			}
			var got errorResponse
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatalf("decode error response: %v", err)
			}
			if got.Error != tc.wantCode {
				t.Fatalf("error code = %q, want %q", got.Error, tc.wantCode)
			}
		})
	}
}

func TestInboxEndpoint(t *testing.T) {
	signedInUser := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	items := []capsule.InboxItem{{
		CapsuleID: "74aee73f-fe1d-4dc3-a288-2d8aa5e02305",
		Title:     "Coffee",
		UnlockAt:  time.Date(2026, 12, 11, 12, 0, 0, 0, time.UTC),
		Status:    "not_due",
	}}
	for _, tc := range []struct {
		name, token, user, body string
		status                  int
		items                   []capsule.InboxItem
		err                     error
	}{
		{"missing token", "", "", `{"error":"unauthorized"}`, http.StatusUnauthorized, nil, nil},
		{"empty inbox", "valid-token", signedInUser, `[]`, http.StatusOK, nil, nil},
		{"signed-in recipient", "valid-token", signedInUser,
			`[{"capsule_id":"74aee73f-fe1d-4dc3-a288-2d8aa5e02305","title":"Coffee","unlock_at":"2026-12-11T12:00:00Z","status":"not_due"}]`,
			http.StatusOK, items, nil},
		{"repository error", "valid-token", signedInUser, `{"error":"internal_error"}`, http.StatusInternalServerError, nil, errors.New("database unavailable")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var queriedUser string
			repo := &stubRepo{inboxFn: func(_ context.Context, user string) ([]capsule.InboxItem, error) {
				queriedUser = user
				return tc.items, tc.err
			}}
			h := newTestAPI(repo, stubReadiness{}).Handler()
			rec := doRequest(t, h, http.MethodGet, "/v1/inbox?recipient_id=74aee73f-fe1d-4dc3-a288-2d8aa5e02305", tc.token, "")
			if rec.Code != tc.status || strings.TrimSpace(rec.Body.String()) != tc.body || queriedUser != tc.user {
				t.Fatalf("inbox: status=%d body=%s user=%q", rec.Code, rec.Body.String(), queriedUser)
			}
		})
	}
}

func TestPassportCursorParsing(t *testing.T) {
	validID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	var gotCursor *capsule.Unlock
	repo := &stubRepo{
		passportFn: func(_ context.Context, _ string, cursor *capsule.Unlock) ([]capsule.Entry, error) {
			gotCursor = cursor
			return []capsule.Entry{}, nil
		},
	}
	h := newTestAPI(repo, stubReadiness{}).Handler()

	rec := doRequest(t, h, http.MethodGet, "/v1/passport", "valid-token", "")
	if rec.Code != http.StatusOK || gotCursor != nil {
		t.Fatalf("empty cursor: status=%d cursor=%+v", rec.Code, gotCursor)
	}

	rec = doRequest(t, h, http.MethodGet, "/v1/passport?before=2026-06-01T00:00:00Z", "valid-token", "")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("partial cursor status = %d, want 400", rec.Code)
	}

	rec = doRequest(t, h, http.MethodGet, "/v1/passport?before=2026-06-01T00:00:00Z&capsule_id="+validID, "valid-token", "")
	if rec.Code != http.StatusOK || gotCursor == nil || gotCursor.CapsuleID != validID {
		t.Fatalf("valid cursor: status=%d cursor=%+v", rec.Code, gotCursor)
	}
}

func TestUnlockEndpoint(t *testing.T) {
	validID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	unlockedAt := time.Date(2026, 6, 1, 10, 0, 0, 0, time.UTC)
	repo := &stubRepo{
		unlockFn: func(_ context.Context, _, id string, _ capsule.Sample, _ func(time.Time, time.Time, float64, int, capsule.Sample) error) (capsule.Unlock, error) {
			return capsule.Unlock{CapsuleID: id, UnlockedAt: unlockedAt}, nil
		},
	}
	h := newTestAPI(repo, stubReadiness{}).Handler()

	rec := doRequest(t, h, http.MethodPost, "/v1/capsules/"+validID+"/unlock", "valid-token", `{"accuracy_m":5,"observed_at":"2026-06-01T10:00:00Z"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("missing coordinates status = %d, want 400", rec.Code)
	}

	rec = doRequest(t, h, http.MethodPost, "/v1/capsules/"+validID+"/unlock", "valid-token", `{"latitude":16.06,"longitude":108.22,"accuracy_m":5,"observed_at":"2026-06-01T10:00:00Z"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("valid unlock status = %d, want 200 (body=%s)", rec.Code, rec.Body.String())
	}
}
