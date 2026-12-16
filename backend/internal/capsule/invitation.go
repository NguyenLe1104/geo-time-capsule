package capsule

import (
	"context"
	"crypto/sha256"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	InvitePending = "pending"
	InviteClaimed = "claimed"
	InviteExpired = "expired"
	InviteRevoked = "revoked"
)

type Invitation struct {
	CreatedAt        time.Time `json:"-"`
	CapsuleID        string    `json:"capsule_id"`
	Title            string    `json:"title"`
	ExpiresAt        time.Time `json:"expires_at"`
	UnlockAt         time.Time `json:"unlock_at"`
	Center           Point     `json:"center"`
	RadiusM          int       `json:"radius_m"`
	DiscoveryMode    string    `json:"discovery_mode"`
	Status           string    `json:"status"`
	ExpectedUsername string    `json:"expected_username,omitempty"`
	Claimant         *User     `json:"claimant,omitempty"`
}

type InviteReceipt struct {
	Published bool `json:"published"`
}

func InvitationStatus(now, expiresAt time.Time, claimed, revoked bool) string {
	switch {
	case revoked:
		return InviteRevoked
	case claimed:
		return InviteClaimed
	case !now.Before(expiresAt):
		return InviteExpired
	default:
		return InvitePending
	}
}

func randomCodeHash(raw string) ([32]byte, error) {
	code := strings.ToLower(strings.TrimSpace(raw))
	value, err := uuid.Parse(code)
	if err != nil || value.String() != code || value.Version() != 4 || value.Variant() != uuid.RFC4122 {
		return [32]byte{}, ErrInvalid
	}
	return sha256.Sum256(value[:]), nil
}

func invitationTTL(seconds *int) (time.Duration, error) {
	if seconds == nil {
		return 72 * time.Hour, nil
	}
	if *seconds < 1 || *seconds > 7*24*60*60 {
		return 0, ErrInvalid
	}
	return time.Duration(*seconds) * time.Second, nil
}

func (s Service) CreateInvitation(ctx context.Context, owner string, d Draft, code, expected string, seconds *int) (string, error) {
	if !ValidID(d.ID) || d.Visibility != VisibilityPrivate || d.RecipientID != "" {
		return "", ErrInvalid
	}
	// Keep the unsealed draft private to its owner under the existing database constraint.
	d.RecipientID = owner
	d, err := prepareDraft(d)
	if err != nil {
		return "", err
	}
	expected = strings.TrimSpace(expected)
	if expected != "" {
		var ok bool
		if expected, ok = NormalizeHandle(expected); !ok {
			return "", ErrInvalid
		}
	}
	hash, err := randomCodeHash(code)
	if err != nil {
		return "", err
	}
	ttl, err := invitationTTL(seconds)
	if err != nil {
		return "", err
	}
	return d.ID, s.Repo.CreateInvitation(ctx, owner, d, hash, expected, ttl)
}

func (s Service) Invitations(ctx context.Context, owner string, page *ListPage) ([]Invitation, error) {
	items, err := s.Repo.Invitations(ctx, owner, page)
	if items == nil && err == nil {
		items = []Invitation{}
	}
	return items, err
}

func (s Service) ClaimInvitation(ctx context.Context, user User, code string) (InviteReceipt, error) {
	hash, err := randomCodeHash(code)
	if err != nil {
		return InviteReceipt{}, err
	}
	return s.Repo.ClaimInvitation(ctx, user, hash)
}

func (s Service) RevokeInvitation(ctx context.Context, owner, id string) error {
	return s.Repo.RevokeInvitation(ctx, owner, id)
}

func (s Service) RenewInvitation(ctx context.Context, owner, id, code string) error {
	hash, err := randomCodeHash(code)
	if err != nil {
		return err
	}
	return s.Repo.RenewInvitation(ctx, owner, id, hash, 72*time.Hour)
}

func (s Service) PublishInvitation(ctx context.Context, owner, id, recipient string) error {
	if !ValidID(recipient) {
		return ErrInvalid
	}
	return s.publish(ctx, owner, id, recipient)
}
