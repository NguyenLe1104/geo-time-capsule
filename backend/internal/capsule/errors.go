package capsule

import "errors"

var (
	ErrMissing         = errors.New("not_found")
	ErrInvalid         = errors.New("invalid_request")
	ErrConflict        = errors.New("conflict")
	ErrEarly           = errors.New("too_early")
	ErrOutside         = errors.New("outside_radius")
	ErrLocation        = errors.New("invalid_location")
	ErrLocked          = errors.New("locked")
	ErrMedia           = errors.New("invalid_media")
	ErrInviteExpired   = errors.New("invite_expired")
	ErrInviteRevoked   = errors.New("invite_revoked")
	ErrInviteRecipient = errors.New("invite_recipient_required")
)
