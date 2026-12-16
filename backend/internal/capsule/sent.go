package capsule

import (
	"context"
	"time"
)

type SendState struct {
	Published bool `json:"published"`
	Invited   bool `json:"invited"`
}

type SentItem struct {
	CapsuleID        string    `json:"capsule_id"`
	Title            string    `json:"title"`
	UnlockAt         time.Time `json:"unlock_at"`
	SealedAt         time.Time `json:"sealed_at"`
	Visibility       string    `json:"visibility"`
	Recipient        string    `json:"recipient_username,omitempty"`
	InvitationStatus string    `json:"invitation_status,omitempty"`
}

func (s Service) Sent(ctx context.Context, owner string, page *ListPage) ([]SentItem, error) {
	items, err := s.Repo.Sent(ctx, owner, page)
	if items == nil && err == nil {
		items = []SentItem{}
	}
	return items, err
}

func (s Service) SendState(ctx context.Context, owner, id string) (SendState, error) {
	return s.Repo.SendState(ctx, owner, id)
}

func (s Service) DiscardDraft(ctx context.Context, owner, id string) error {
	return s.Repo.DiscardDraft(ctx, owner, id)
}
