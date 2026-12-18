package capsule

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type communityRepo struct {
	Repository
	input    ProfileInput
	filters  LibraryFilters
	reaction *Reaction
	target   string
}

func (r *communityRepo) SaveProfile(_ context.Context, _ string, p ProfileInput) error {
	r.input = p
	return nil
}

func (r *communityRepo) Library(_ context.Context, _ string, f LibraryFilters) (LibraryPage, error) {
	r.filters = f
	return LibraryPage{}, nil
}

func (r *communityRepo) SaveFeedback(_ context.Context, _, _ string, input *Reaction) error {
	r.reaction = input
	return nil
}

func (r *communityRepo) RestrictUser(_ context.Context, _, target string, _ bool) error {
	r.target = target
	return nil
}

func TestCommunityValidation(t *testing.T) {
	ctx := t.Context()
	repo := &communityRepo{}
	s := Service{Repo: repo}
	name := strings.Repeat("ế", 60)
	profile := ProfileInput{DisplayName: " " + name + " ", Avatar: "sun", ProfileVisibility: "private", AllowRequests: true}
	if err := s.SaveProfile(ctx, "user", profile); err != nil || repo.input.DisplayName != name {
		t.Fatal("valid profile rejected", err)
	}
	for _, bad := range []ProfileInput{
		{DisplayName: name + "a", Avatar: "sun", ProfileVisibility: "private"},
		{DisplayName: " ", Avatar: "sun", ProfileVisibility: "private"},
		{DisplayName: "a\nb", Avatar: "sun", ProfileVisibility: "private"},
		{DisplayName: "Alice", Avatar: "url", ProfileVisibility: "private"},
		{DisplayName: "Alice", Avatar: "sun", ProfileVisibility: "public"},
	} {
		if !errors.Is(s.SaveProfile(ctx, "user", bad), ErrInvalid) {
			t.Error("invalid profile accepted")
		}
	}
	f := LibraryFilters{Folder: "inbox", Username: " BoB ", Query: " Hello ", Status: "opened", Order: "oldest"}
	if _, err := s.Library(ctx, "user", f); err != nil || repo.filters.Username != "bob" || repo.filters.Query != "Hello" {
		t.Fatal("library normalization")
	}
	for _, bad := range []LibraryFilters{
		{Folder: "all", Order: "oldest"}, {Folder: "inbox", Order: "oldest", Offset: -1},
		{Folder: "sent", Order: "oldest", Status: "unknown"}, {Folder: "sent", Order: "oldest", Username: "bad handle"},
		{Folder: "sent", Order: "oldest", Query: strings.Repeat("a", 101)}, {Folder: "sent", Order: "unknown"},
	} {
		if _, err := s.Library(ctx, "user", bad); !errors.Is(err, ErrInvalid) {
			t.Fatal("bad library filter accepted")
		}
	}
	if _, err := s.Notices(ctx, "user", -1); !errors.Is(err, ErrInvalid) {
		t.Fatal("negative offset")
	}
	if err := s.ReadNotice(ctx, "user", "id", "other"); !errors.Is(err, ErrInvalid) {
		t.Fatal("unexpected notice kind")
	}
	if err := s.FriendAction(ctx, "user", "user", "block"); !errors.Is(err, ErrInvalid) {
		t.Fatal("self action")
	}
	if err := s.FriendAction(ctx, "user", "another", "approve"); !errors.Is(err, ErrInvalid) {
		t.Fatal("unsupported friend action")
	}
}

func TestCommunityFeedbackAndModeration(t *testing.T) {
	ctx := t.Context()
	repo := &communityRepo{}
	s := Service{Repo: repo}
	message := strings.Repeat("ế", 500)
	if err := s.React(ctx, "user", "box", Reaction{Reaction: "wow", Message: " " + message}); err != nil || repo.reaction.Message != message {
		t.Fatal("valid reply failed")
	}
	for _, bad := range []Reaction{{Reaction: "heart", Message: message + "!"}, {Reaction: "other"}, {Reaction: "thanks", Message: "a\x00"}} {
		if !errors.Is(s.React(ctx, "user", "box", bad), ErrInvalid) {
			t.Fatal("invalid reply accepted")
		}
	}
	if err := s.ClearReaction(ctx, "user", "box"); err != nil || repo.reaction != nil {
		t.Fatal("delete failed")
	}
	if _, err := s.OperatorUsers(ctx, false, ""); !errors.Is(err, ErrMissing) {
		t.Fatal("role check missing")
	}
	if !errors.Is(s.RestrictUser(ctx, false, "user", "target", true), ErrMissing) || repo.target != "" {
		t.Fatal("ordinary user changed restriction")
	}
	if !errors.Is(s.RestrictUser(ctx, true, "user", "user", true), ErrInvalid) {
		t.Fatal("self restriction allowed")
	}
	if err := s.RestrictUser(ctx, true, "user", "target", true); err != nil || repo.target != "target" {
		t.Fatal("moderator action failed")
	}
}
