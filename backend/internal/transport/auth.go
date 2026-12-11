package transport

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"geotimecapsule/internal/capsule"
	"github.com/coreos/go-oidc/v3/oidc"
)

type Identity struct {
	Issuer   string
	Subject  string
	Username string
}

type TokenVerifier interface {
	Verify(ctx context.Context, rawToken string) (Identity, error)
}

type OIDCVerifier struct {
	Verifier *oidc.IDTokenVerifier
}

func (v OIDCVerifier) Verify(ctx context.Context, rawToken string) (Identity, error) {
	if v.Verifier == nil {
		return Identity{}, errors.New("oidc verifier is not configured")
	}
	token, err := v.Verifier.Verify(ctx, rawToken)
	if err != nil || token.Subject == "" {
		return Identity{}, errors.New("invalid token")
	}
	var claims struct {
		Username string `json:"preferred_username"`
		Type     string `json:"typ"`
	}
	if err := token.Claims(&claims); err != nil || claims.Type != "Bearer" {
		return Identity{}, errors.New("invalid token claims")
	}
	return Identity{
		Issuer:   token.Issuer,
		Subject:  token.Subject,
		Username: claims.Username,
	}, nil
}

func (a API) withID(next func(http.ResponseWriter, *http.Request, string, string)) http.HandlerFunc {
	return a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		id := r.PathValue("id")
		if !capsule.ValidID(id) {
			fail(w, capsule.ErrMissing)
			return
		}
		next(w, r, user.ID, id)
	})
}

func (a API) authorize(next func(http.ResponseWriter, *http.Request, capsule.User)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		header := r.Header.Get("Authorization")
		token, ok := strings.CutPrefix(header, "Bearer ")
		if !ok || token == "" || len(token) > 8192 || a.Verifier == nil {
			reply(w, http.StatusUnauthorized, errorResponse{Error: "unauthorized"})
			return
		}
		identity, err := a.Verifier.Verify(r.Context(), token)
		if err != nil || identity.Subject == "" || identity.Issuer == "" {
			reply(w, http.StatusUnauthorized, errorResponse{Error: "unauthorized"})
			return
		}
		user, err := a.UseCases.Account(r.Context(), identity.Issuer, identity.Subject, identity.Username)
		if err != nil {
			fail(w, err)
			return
		}
		next(w, r, user)
	}
}
