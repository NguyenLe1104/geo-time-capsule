package capsule

import (
	"context"
	"errors"
	"testing"
	"time"
)

const (
	testInviteCode  = "43369eb0-be53-432e-9ce1-cc8a5aba9f04"
	testInviteDraft = "43369eb0-be53-432e-9ce1-cc8a5aba9f03"
	testInviteOwner = "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
)

func TestInvitationStatus(t *testing.T) {
	expires := time.Date(2026, 12, 12, 0, 0, 0, 0, time.UTC)
	for _, tt := range []struct {
		name             string
		now              time.Time
		claimed, revoked bool
		want             string
	}{
		{name: "before expiry", now: expires.Add(-time.Second), want: InvitePending},
		{name: "exact deadline", now: expires, want: InviteExpired},
		{name: "claim survives deadline", now: expires.Add(time.Hour), claimed: true, want: InviteClaimed},
		{name: "revoked claim", now: expires, claimed: true, revoked: true, want: InviteRevoked},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got := InvitationStatus(tt.now, expires, tt.claimed, tt.revoked); got != tt.want {
				t.Fatalf("status = %s, want %s", got, tt.want)
			}
		})
	}
}

type invitationRepo struct {
	Repository
	called bool
	draft  Draft
	hash   [32]byte
	handle string
	ttl    time.Duration
}

func (f *invitationRepo) CreateInvitation(_ context.Context, _ string, draft Draft, hash [32]byte, expected string, ttl time.Duration) error {
	f.called, f.draft, f.hash, f.handle, f.ttl = true, draft, hash, expected, ttl
	return nil
}

func TestCreateInvitation(t *testing.T) {
	draft := Draft{
		ID: testInviteDraft, Title: " A memory ", Visibility: VisibilityPrivate, DiscoveryMode: DiscoveryPin,
		RadiusM: 100, UnlockAt: time.Date(2026, 12, 12, 0, 0, 0, 0, time.UTC),
	}
	previousDraft := draft
	previousDraft.RecipientID = testInviteOwner
	invalidTTL := 0
	for _, tt := range []struct {
		name, code, handle string
		draft              Draft
		seconds            *int
		invalid            bool
	}{
		{name: "private draft without registered recipient", draft: draft, code: testInviteCode, handle: " Future-Beta "},
		{name: "explicit recipient", draft: previousDraft, code: testInviteCode, invalid: true},
		{name: "invalid UUID version", draft: draft, code: "43369eb0-be53-732e-9ce1-cc8a5aba9f04", invalid: true},
		{name: "bad username", draft: draft, code: testInviteCode, handle: "username@example.com", invalid: true},
		{name: "invalid lifetime", draft: draft, code: testInviteCode, seconds: &invalidTTL, invalid: true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			repo := &invitationRepo{}
			id, err := (Service{Repo: repo}).CreateInvitation(context.Background(), testInviteOwner, tt.draft, tt.code, tt.handle, tt.seconds)
			if tt.invalid {
				if !errors.Is(err, ErrInvalid) || repo.called {
					t.Fatalf("invalid input reached the repository or returned the wrong error: %v", err)
				}
				return
			}
			if err != nil || !repo.called || id != testInviteDraft || repo.draft.RecipientID != testInviteOwner ||
				repo.draft.Title != "A memory" || repo.handle != "future-beta" || repo.hash == [32]byte{} || repo.ttl != 72*time.Hour {
				t.Fatalf("unexpected invitation draft: %s, %v", id, err)
			}
		})
	}
}
