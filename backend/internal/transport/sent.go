package transport

import (
	"net/http"

	"geotimecapsule/internal/capsule"
)

func (a API) handleSendState(w http.ResponseWriter, r *http.Request, user, id string) {
	state, err := a.UseCases.SendState(r.Context(), user, id)
	send(w, http.StatusOK, state, err)
}

func (a API) handleDiscardDraft(w http.ResponseWriter, r *http.Request, user, id string) {
	err := a.UseCases.DiscardDraft(r.Context(), user, id)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handleSent(w http.ResponseWriter, r *http.Request, user capsule.User) {
	items, err := a.UseCases.Sent(r.Context(), user.ID)
	send(w, http.StatusOK, items, err)
}
