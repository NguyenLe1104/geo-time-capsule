package transport

import (
	"net/http"

	"geotimecapsule/internal/capsule"
)

func (a API) handleCreateMeetup(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var req capsule.MeetupRequest
	if !decode(w, r, &req) {
		return
	}
	err := a.UseCases.CreateMeetup(r.Context(), user.ID, req)
	send(w, http.StatusCreated, idResponse{ID: req.ID}, err)
}

func (a API) handleMeetups(w http.ResponseWriter, r *http.Request, user capsule.User) {
	items, err := a.UseCases.Meetups(r.Context(), user.ID)
	send(w, http.StatusOK, items, err)
}

func (a API) handleMeetup(w http.ResponseWriter, r *http.Request, user, id string) {
	item, err := a.UseCases.Meetup(r.Context(), user, id)
	send(w, http.StatusOK, item, err)
}

func (a API) handleAcceptMeetup(w http.ResponseWriter, r *http.Request, user, id string) {
	var req *struct{}
	if !decode(w, r, &req) {
		return
	}
	if req == nil {
		fail(w, capsule.ErrInvalid)
		return
	}
	err := a.UseCases.AcceptMeetup(r.Context(), user, id)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handleSealMeetup(w http.ResponseWriter, r *http.Request, user, id string) {
	var req struct {
		Center  coordinates `json:"center"`
		RadiusM int         `json:"radius_m"`
		Audio   bool        `json:"audio"`
		Message string      `json:"message"`
	}
	if !decode(w, r, &req) {
		return
	}
	center, ok := req.Center.validate(w)
	if !ok {
		return
	}
	note := capsule.MeetupNote{Center: center, RadiusM: req.RadiusM, Message: req.Message, Audio: req.Audio}
	err := a.UseCases.SealMeetup(r.Context(), user, id, note)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}

func (a API) handleMeetupMemories(w http.ResponseWriter, r *http.Request, user capsule.User) {
	items, err := a.UseCases.MeetupMemories(r.Context(), user.ID)
	send(w, http.StatusOK, items, err)
}

func (a API) handleMeetupUpload(w http.ResponseWriter, r *http.Request, user, id string) {
	var req uploadTicketRequest
	if !decode(w, r, &req) {
		return
	}
	ticket, err := a.UseCases.UploadMeetupAudio(r.Context(), user, id, req.Kind)
	send(w, http.StatusOK, ticket, err)
}

func (a API) handleVisitMeetup(w http.ResponseWriter, r *http.Request, user, id string) {
	var req unlockRequest
	if !decode(w, r, &req) {
		return
	}
	sample, ok := req.toSample(w)
	if !ok {
		return
	}
	err := a.UseCases.VisitMeetup(r.Context(), user, id, sample)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}
