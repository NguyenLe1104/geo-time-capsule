package capsule

import (
	"context"
	"errors"
	"testing"
)

type notificationRepo struct {
	Repository
	owner  string
	device NotificationDevice
}

func (r *notificationRepo) SetNotificationDevice(_ context.Context, owner string, device NotificationDevice) error {
	r.owner, r.device = owner, device
	return nil
}

func TestSetNotificationDevice(t *testing.T) {
	for _, tc := range []struct {
		name   string
		device NotificationDevice
		err    error
	}{
		{"new only", NotificationDevice{Token: "ExpoPushToken[test_123]", NewCapsules: true}, nil},
		{"due only", NotificationDevice{Token: "ExponentPushToken[test-123]", DueCapsules: true}, nil},
		{"unregister", NotificationDevice{Token: "ExpoPushToken[test_123]"}, nil},
		{"reject ordinary push credentials", NotificationDevice{Token: "different-token", NewCapsules: true}, ErrInvalid},
		{"reject empty token", NotificationDevice{}, ErrInvalid},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &notificationRepo{}
			err := (Service{Repo: repo}).SetNotificationDevice(t.Context(), "owner", tc.device)
			if !errors.Is(err, tc.err) {
				t.Fatalf("SetNotificationDevice error = %v, want %v", err, tc.err)
			}
			if tc.err == nil && (repo.owner != "owner" || repo.device != tc.device) {
				t.Fatal("device preferences were not forwarded for the authenticated owner")
			}
		})
	}
}
