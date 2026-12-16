package capsule

import (
	"context"
	"errors"
	"time"
)

var (
	ErrRateLimited    = errors.New("rate_limited")
	ErrAccountDeleted = errors.New("account_deleted")
)

const InvitationsPerMinute = 20

type Report struct {
	ID        string    `json:"id"`
	CapsuleID string    `json:"capsule_id"`
	Reason    string    `json:"reason"`
	CreatedAt time.Time `json:"created_at"`
}

func (s Service) DeletionConfirmed(ctx context.Context, receipt string) (bool, error) {
	hash, err := randomCodeHash(receipt)
	if err != nil {
		return false, err
	}
	return s.Repo.DeletionConfirmed(ctx, hash)
}

func (s Service) RequestDeletion(ctx context.Context, user, confirm, receipt string) error {
	if confirm != "DELETE" {
		return ErrInvalid
	}
	if receipt == "" {
		return s.Repo.RequestDeletion(ctx, user, nil)
	}
	hash, err := randomCodeHash(receipt)
	if err != nil {
		return err
	}
	return s.Repo.RequestDeletion(ctx, user, hash[:])
}

func (s Service) ReportCapsule(ctx context.Context, user, id, reason string) error {
	switch reason {
	case "spam", "abuse", "other":
		return s.Repo.ReportCapsule(ctx, user, id, reason)
	default:
		return ErrInvalid
	}
}

func (s Service) BlockSender(ctx context.Context, user, id string) error {
	return s.Repo.BlockSender(ctx, user, id)
}

func (s Service) Reports(ctx context.Context, operator bool) ([]Report, error) {
	if !operator {
		return nil, ErrMissing
	}
	return s.Repo.Reports(ctx)
}

func (s Service) ResolveReport(ctx context.Context, operator bool, user, id, decision string) error {
	if !operator {
		return ErrMissing
	}
	if decision != "remove" && decision != "dismiss" {
		return ErrInvalid
	}
	return s.Repo.ResolveReport(ctx, user, id, decision)
}
