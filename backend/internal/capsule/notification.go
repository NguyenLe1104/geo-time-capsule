package capsule

import (
	"context"
	"regexp"
)

var pushToken = regexp.MustCompile(`^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{1,150}\]$`)

type NotificationDevice struct {
	Token       string `json:"token"`
	NewCapsules bool   `json:"new_capsules"`
	DueCapsules bool   `json:"due_capsules"`
}

type NotificationDelivery struct {
	Token       string
	Ticket      string
	CapsuleID   string
	RecipientID string
	Kind        string
}

type NotificationResult struct {
	Ticket        string
	Done          bool
	InvalidDevice bool
}

func (s Service) SetNotificationDevice(ctx context.Context, owner string, device NotificationDevice) error {
	if !pushToken.MatchString(device.Token) {
		return ErrInvalid
	}
	return s.Repo.SetNotificationDevice(ctx, owner, device)
}
