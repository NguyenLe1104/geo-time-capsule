package transport

import (
	"net/http"
	"time"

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
	sendList(w, r, user.ID, a.UseCases.Sent, func(item capsule.SentItem) (time.Time, string) {
		return item.SealedAt, item.CapsuleID
	})
}
