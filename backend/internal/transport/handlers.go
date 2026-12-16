package transport

import (
	"net/http"
	"time"

	"geotimecapsule/internal/capsule"
)

func (a API) handleLive(w http.ResponseWriter, _ *http.Request) {
	reply(w, http.StatusOK, statusResponse{Status: "ok"})
}

func (a API) handleReady(w http.ResponseWriter, r *http.Request) {
	if a.Readiness == nil || a.Readiness.Ready(r.Context()) != nil {
		reply(w, http.StatusServiceUnavailable, errorResponse{Error: "database_unavailable"})
		return
	}
	reply(w, http.StatusOK, statusResponse{Status: "ok"})
}

func (a API) handleMe(w http.ResponseWriter, _ *http.Request, user capsule.User) {
	reply(w, http.StatusOK, user)
}

func (a API) handleRecipient(w http.ResponseWriter, r *http.Request, _ capsule.User) {
	recipient, err := a.UseCases.Recipient(r.Context(), r.PathValue("username"))
	send(w, http.StatusOK, recipient, err)
}

func (a API) handleCreateDraft(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var req createDraftRequest
	if !decode(w, r, &req) {
		return
	}
	draft, ok := req.toDraft(w)
	if !ok {
		return
	}
	id, err := a.UseCases.Create(r.Context(), user.ID, draft)
	send(w, http.StatusCreated, idResponse{ID: id}, err)
}

func (a API) handleUpload(w http.ResponseWriter, r *http.Request, user, id string) {
	var req uploadTicketRequest
	if !decode(w, r, &req) {
		return
	}
	file, err := a.UseCases.Upload(r.Context(), user, id, req.Kind)
	send(w, http.StatusOK, file, err)
}

func (a API) handlePublish(w http.ResponseWriter, r *http.Request, user, id string) {
	err := a.UseCases.Publish(r.Context(), user, id)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handleNearby(w http.ResponseWriter, r *http.Request, user capsule.User) {
	p, ok := point(w, r)
	if !ok {
		return
	}
	cards, err := a.UseCases.Nearby(r.Context(), user.ID, p)
	send(w, http.StatusOK, cards, err)
}

func (a API) handleRadar(w http.ResponseWriter, r *http.Request, user, id string) {
	p, ok := point(w, r)
	if !ok {
		return
	}
	result, err := a.UseCases.Radar(r.Context(), user, id, p)
	send(w, http.StatusOK, result, err)
}

func (a API) handleUnlock(w http.ResponseWriter, r *http.Request, user, id string) {
	var req unlockRequest
	if !decode(w, r, &req) {
		return
	}
	sample, ok := req.toSample(w)
	if !ok {
		return
	}
	result, err := a.UseCases.Unlock(r.Context(), user, id, sample)
	send(w, http.StatusOK, result, err)
}

func (a API) handleContent(w http.ResponseWriter, r *http.Request, user, id string) {
	body, err := a.UseCases.Content(r.Context(), user, id)
	send(w, http.StatusOK, body, err)
}

func (a API) handleOpening(w http.ResponseWriter, r *http.Request, user, id string) {
	item, err := a.UseCases.Opening(r.Context(), user, id)
	send(w, http.StatusOK, item, err)
}

func (a API) handleInbox(w http.ResponseWriter, r *http.Request, user capsule.User) {
	sendList(w, r, user.ID, a.UseCases.Inbox, func(item capsule.InboxItem) (time.Time, string) {
		return item.UnlockAt, item.CapsuleID
	})
}

func (a API) handlePassport(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var cursor *capsule.Unlock
	before, id := r.URL.Query().Get("before"), r.URL.Query().Get("capsule_id")
	if before != "" || id != "" {
		t, err := time.Parse(time.RFC3339Nano, before)
		if err != nil || !capsule.ValidID(id) {
			fail(w, capsule.ErrInvalid)
			return
		}
		cursor = &capsule.Unlock{CapsuleID: id, UnlockedAt: t}
	}
	items, err := a.UseCases.Passport(r.Context(), user.ID, cursor)
	send(w, http.StatusOK, items, err)
}
