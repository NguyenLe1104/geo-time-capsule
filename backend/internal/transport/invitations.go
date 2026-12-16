package transport

import (
	_ "embed"
	"io"
	"net/http"
	"time"

	"geotimecapsule/internal/capsule"
)

//go:embed invite.html
var invitationPage string

//go:embed invite.js
var invitationScript string

func handleInvitationPage(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
	_, _ = io.WriteString(w, invitationPage)
}

func handleInvitationScript(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	_, _ = io.WriteString(w, invitationScript)
}

type invitationCodeRequest struct {
	Code string `json:"code"`
}

func (a API) handleCreateInvitation(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var body struct {
		createDraftRequest
		invitationCodeRequest
		Expected  string `json:"expected_username"`
		ExpiresIn *int   `json:"expires_in_seconds"`
	}
	if !decode(w, r, &body) {
		return
	}
	draft, ok := body.toDraft(w)
	if !ok {
		return
	}
	id, err := a.UseCases.CreateInvitation(r.Context(), user.ID, draft, body.Code, body.Expected, body.ExpiresIn)
	send(w, http.StatusCreated, idResponse{ID: id}, err)
}

func (a API) handleInvitations(w http.ResponseWriter, r *http.Request, user capsule.User) {
	sendList(w, r, user.ID, a.UseCases.Invitations, func(item capsule.Invitation) (time.Time, string) {
		return item.CreatedAt, item.CapsuleID
	})
}

func (a API) handleClaimInvitation(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var body invitationCodeRequest
	if !decode(w, r, &body) {
		return
	}
	receipt, err := a.UseCases.ClaimInvitation(r.Context(), user, body.Code)
	send(w, http.StatusOK, receipt, err)
}

func (a API) handleRevokeInvitation(w http.ResponseWriter, r *http.Request, user, id string) {
	err := a.UseCases.RevokeInvitation(r.Context(), user, id)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handleRenewInvitation(w http.ResponseWriter, r *http.Request, user, id string) {
	var body invitationCodeRequest
	if !decode(w, r, &body) {
		return
	}
	err := a.UseCases.RenewInvitation(r.Context(), user, id, body.Code)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handlePublishInvitation(w http.ResponseWriter, r *http.Request, user, id string) {
	var body struct {
		RecipientID string `json:"recipient_id"`
	}
	if !decode(w, r, &body) {
		return
	}
	err := a.UseCases.PublishInvitation(r.Context(), user, id, body.RecipientID)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}
