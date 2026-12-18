package transport

import (
	"net/http"
	"strconv"

	"geotimecapsule/internal/capsule"
)

// Restricted accounts retain read, safety, deletion and withdrawal actions.
// Use the matched ServeMux pattern, never a path supplied in the body.
func sendsContent(pattern string) bool {
	switch pattern {
	case "POST /v1/capsules", "POST /v1/capsules/{id}/uploads", "POST /v1/capsules/{id}/publish",
		"POST /v1/invitations", "POST /v1/invitations/{id}/renew", "POST /v1/invitations/{id}/publish",
		"POST /v1/journeys", "POST /v1/meetups", "POST /v1/meetups/{id}/uploads", "POST /v1/meetups/{id}/seal",
		"POST /v1/profile", "POST /v1/friends", "POST /v1/capsules/{id}/feedback":
		return true
	}
	return false
}

func communityResult(w http.ResponseWriter, err error) {
	send(w, http.StatusOK, statusResponse{"ok"}, err)
}

func (a API) registerCommunity(mux *http.ServeMux) {
	s := a.UseCases
	mux.HandleFunc("GET /v1/profile", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		p, err := s.Profile(r.Context(), u.ID, operator(r.Context()))
		send(w, http.StatusOK, p, err)
	}))

	mux.HandleFunc("POST /v1/profile", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		var input struct {
			DisplayName string `json:"display_name"`
			Avatar      string `json:"avatar"`
			Visibility  string `json:"profile_visibility"`
			Allow       *bool  `json:"allow_requests"`
		}
		if !decode(w, r, &input) {
			return
		}
		if input.Allow == nil {
			fail(w, capsule.ErrInvalid)
			return
		}
		communityResult(w, s.SaveProfile(r.Context(), u.ID, capsule.ProfileInput{
			DisplayName: input.DisplayName, Avatar: input.Avatar, ProfileVisibility: input.Visibility, AllowRequests: *input.Allow,
		}))
	}))

	mux.HandleFunc("GET /v1/blocks", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		blocks, err := s.Blocks(r.Context(), u.ID)
		send(w, http.StatusOK, blocks, err)
	}))

	mux.HandleFunc("POST /v1/blocks/{id}/remove", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		if !decode(w, r, &struct{}{}) {
			return
		}
		communityResult(w, s.Unblock(r.Context(), user, id))
	}))

	mux.HandleFunc("GET /v1/friends", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		friends, err := s.Friends(r.Context(), u.ID)
		send(w, http.StatusOK, friends, err)
	}))

	mux.HandleFunc("POST /v1/friends", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		var input struct {
			Username string `json:"username"`
		}
		if !decode(w, r, &input) {
			return
		}
		communityResult(w, s.RequestFriend(r.Context(), u.ID, input.Username))
	}))

	mux.HandleFunc("POST /v1/friends/{id}", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var input struct {
			Action string `json:"action"`
		}
		if !decode(w, r, &input) {
			return
		}
		communityResult(w, s.FriendAction(r.Context(), user, id, input.Action))
	}))

	mux.HandleFunc("GET /v1/notices", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		offset := 0
		if q := r.URL.Query(); q.Has("offset") {
			n, err := strconv.Atoi(q.Get("offset"))
			if err != nil {
				fail(w, capsule.ErrInvalid)
				return
			}
			offset = n
		}
		page, err := s.Notices(r.Context(), u.ID, offset)
		send(w, http.StatusOK, page, err)
	}))

	mux.HandleFunc("POST /v1/notices/{id}/read", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var input struct {
			Kind string `json:"kind"`
		}
		if !decode(w, r, &input) {
			return
		}
		communityResult(w, s.ReadNotice(r.Context(), user, id, input.Kind))
	}))

	mux.HandleFunc("POST /v1/library/search", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		var f capsule.LibraryFilters
		if !decode(w, r, &f) {
			return
		}
		page, err := s.Library(r.Context(), u.ID, f)
		send(w, http.StatusOK, page, err)
	}))

	mux.HandleFunc("GET /v1/capsules/{id}/feedback", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		items, err := s.Feedback(r.Context(), user, id)
		send(w, http.StatusOK, items, err)
	}))

	mux.HandleFunc("POST /v1/capsules/{id}/feedback", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var input capsule.Reaction
		if !decode(w, r, &input) {
			return
		}
		communityResult(w, s.React(r.Context(), user, id, input))
	}))

	mux.HandleFunc("POST /v1/capsules/{id}/feedback/remove", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		if !decode(w, r, &struct{}{}) {
			return
		}
		communityResult(w, s.ClearReaction(r.Context(), user, id))
	}))

	mux.HandleFunc("POST /v1/operator/users/search", a.authorize(func(w http.ResponseWriter, r *http.Request, u capsule.User) {
		if !operator(r.Context()) {
			fail(w, capsule.ErrMissing)
			return
		}
		var input struct {
			Username *string `json:"username"`
		}
		if !decode(w, r, &input) {
			return
		}
		if input.Username == nil {
			fail(w, capsule.ErrInvalid)
			return
		}
		users, err := s.OperatorUsers(r.Context(), operator(r.Context()), *input.Username)
		send(w, http.StatusOK, users, err)
	}))

	mux.HandleFunc("POST /v1/operator/users/{id}/restriction", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		if !operator(r.Context()) {
			fail(w, capsule.ErrMissing)
			return
		}
		var input struct {
			Restricted *bool `json:"restricted"`
		}
		if !decode(w, r, &input) {
			return
		}
		if input.Restricted == nil {
			fail(w, capsule.ErrInvalid)
			return
		}
		communityResult(w, s.RestrictUser(r.Context(), operator(r.Context()), user, id, *input.Restricted))
	}))
}
