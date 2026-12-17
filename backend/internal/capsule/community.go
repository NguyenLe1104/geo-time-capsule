package capsule

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

var ErrRestricted = errors.New("account_restricted")

type ProfileInput struct {
	DisplayName       string `json:"display_name"`
	Avatar            string `json:"avatar"`
	ProfileVisibility string `json:"profile_visibility"`
	AllowRequests     bool   `json:"allow_requests"`
}

type Profile struct {
	User
	ProfileInput
	Operator   bool `json:"operator"`
	Restricted bool `json:"restricted"`
}

// Block IDs identify the caller's block record, never a sender account.
type Block struct {
	ID        string     `json:"id"`
	Username  string     `json:"username"`
	BlockedAt *time.Time `json:"blocked_at"`
}

type Friend struct {
	User
	Status      string `json:"status"`
	DisplayName string `json:"display_name,omitempty"`
	Avatar      string `json:"avatar,omitempty"`
}

type Notice struct {
	CapsuleID  string    `json:"capsule_id"`
	Title      string    `json:"title"`
	Kind       string    `json:"kind"`
	OccurredAt time.Time `json:"occurred_at"`
	Read       bool      `json:"read"`
}

type NoticePage struct {
	Items      []Notice `json:"items"`
	NextOffset *int     `json:"next_offset"`
	Unread     int      `json:"unread"`
}

type LibraryFilters struct {
	Folder   string `json:"folder"`
	Query    string `json:"query"`
	Username string `json:"username"`
	Status   string `json:"status"`
	Order    string `json:"order"`
	Offset   int    `json:"offset"`
}

type LibraryItem struct {
	InboxItem
	Username string `json:"username"`
}

type LibraryPage struct {
	Items      []LibraryItem `json:"items"`
	NextOffset *int          `json:"next_offset"`
}

type Reaction struct {
	Reaction string `json:"reaction"`
	Message  string `json:"message"`
}

type Feedback struct {
	Reaction
	Username  string    `json:"username"`
	UpdatedAt time.Time `json:"updated_at"`
}

type OperatorUser struct {
	User
	Restricted bool `json:"restricted"`
}

func (s Service) Profile(ctx context.Context, user string, moderator bool) (Profile, error) {
	p, err := s.Repo.Profile(ctx, user)
	p.Operator = moderator
	return p, err
}

func (s Service) SaveProfile(ctx context.Context, user string, p ProfileInput) error {
	p.DisplayName = strings.TrimSpace(p.DisplayName)
	if p.DisplayName == "" || utf8.RuneCountInString(p.DisplayName) > 60 || strings.IndexFunc(p.DisplayName, unicode.IsControl) >= 0 ||
		!slices.Contains([]string{"leaf", "sun", "moon", "star", "heart", "wave"}, p.Avatar) ||
		(p.ProfileVisibility != "friends" && p.ProfileVisibility != "private") {
		return ErrInvalid
	}
	return s.Repo.SaveProfile(ctx, user, p)
}

func (s Service) Blocks(ctx context.Context, user string) ([]Block, error) {
	return s.Repo.Blocks(ctx, user)
}

func (s Service) Unblock(ctx context.Context, user, blockID string) error {
	return s.Repo.Unblock(ctx, user, blockID)
}

func (s Service) Friends(ctx context.Context, user string) ([]Friend, error) {
	return s.Repo.Friends(ctx, user)
}

func (s Service) RequestFriend(ctx context.Context, user, username string) error {
	handle, ok := NormalizeHandle(strings.TrimSpace(username))
	if !ok {
		return ErrInvalid
	}
	return s.Repo.RequestFriend(ctx, user, handle)
}

func (s Service) FriendAction(ctx context.Context, user, target, action string) error {
	if user == target || !slices.Contains([]string{"accept", "decline", "cancel", "remove", "block"}, action) {
		return ErrInvalid
	}
	return s.Repo.FriendAction(ctx, user, target, action)
}

func (s Service) Notices(ctx context.Context, user string, offset int) (NoticePage, error) {
	if offset < 0 {
		return NoticePage{}, ErrInvalid
	}
	return s.Repo.Notices(ctx, user, offset)
}

func (s Service) ReadNotice(ctx context.Context, user, id, kind string) error {
	if kind != "new" && kind != "due" {
		return ErrInvalid
	}
	return s.Repo.ReadNotice(ctx, user, id, kind)
}

func (s Service) Library(ctx context.Context, user string, f LibraryFilters) (LibraryPage, error) {
	f.Query = strings.TrimSpace(f.Query)
	f.Username = strings.TrimSpace(f.Username)
	if f.Username != "" {
		handle, ok := NormalizeHandle(f.Username)
		if !ok {
			return LibraryPage{}, ErrInvalid
		}
		f.Username = handle
	}
	if (f.Folder != "sent" && f.Folder != "inbox") || (f.Order != "oldest" && f.Order != "newest") ||
		!slices.Contains([]string{"", "due", "not_due", "opened"}, f.Status) ||
		utf8.RuneCountInString(f.Query) > 100 || strings.ContainsRune(f.Query, 0) || f.Offset < 0 {
		return LibraryPage{}, ErrInvalid
	}
	return s.Repo.Library(ctx, user, f)
}

func (s Service) Feedback(ctx context.Context, user, id string) ([]Feedback, error) {
	return s.Repo.Feedback(ctx, user, id)
}

func (s Service) React(ctx context.Context, user, id string, input Reaction) error {
	input.Message = strings.TrimSpace(input.Message)
	if !slices.Contains([]string{"heart", "smile", "wow", "thanks"}, input.Reaction) ||
		utf8.RuneCountInString(input.Message) > 500 || strings.ContainsRune(input.Message, 0) {
		return ErrInvalid
	}
	return s.Repo.SaveFeedback(ctx, user, id, &input)
}

func (s Service) ClearReaction(ctx context.Context, user, id string) error {
	return s.Repo.SaveFeedback(ctx, user, id, nil)
}

func (s Service) OperatorUsers(ctx context.Context, moderator bool, username string) ([]OperatorUser, error) {
	if !moderator {
		return nil, ErrMissing
	}
	username = strings.TrimSpace(username)
	if username != "" {
		handle, ok := NormalizeHandle(username)
		if !ok {
			return nil, ErrInvalid
		}
		username = handle
	}
	return s.Repo.OperatorUsers(ctx, username)
}

func (s Service) RestrictUser(ctx context.Context, moderator bool, user, target string, restricted bool) error {
	if !moderator {
		return ErrMissing
	}
	if user == target {
		return ErrInvalid
	}
	return s.Repo.RestrictUser(ctx, user, target, restricted)
}
