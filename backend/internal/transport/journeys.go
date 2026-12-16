package transport

import (
	"geotimecapsule/internal/capsule"
	"net/http"
	"time"
)

func (a API) handleCreateJourney(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var req struct {
		ID           string    `json:"id"`
		Kind         string    `json:"kind"`
		Title        string    `json:"title"`
		UnlockAt     time.Time `json:"unlock_at"`
		RecipientIDs []string  `json:"recipient_ids"`
		Code         string    `json:"code"`
		Stops        []struct {
			Center  coordinates `json:"center"`
			RadiusM int         `json:"radius_m"`
			Message string      `json:"message"`
		} `json:"stops"`
	}
	if !decode(w, r, &req) {
		return
	}
	input := capsule.JourneyRequest{ID: req.ID, Kind: req.Kind, Title: req.Title, UnlockAt: req.UnlockAt, RecipientIDs: req.RecipientIDs}
	for _, s := range req.Stops {
		center, ok := s.Center.validate(w)
		if !ok {
			return
		}
		input.Stops = append(input.Stops, capsule.JourneyStop{Center: center, RadiusM: s.RadiusM, Message: s.Message})
	}
	err := a.UseCases.CreateJourney(r.Context(), user.ID, input, req.Code)
	send(w, http.StatusCreated, idResponse{ID: req.ID}, err)
}

func (a API) handleJourneys(w http.ResponseWriter, r *http.Request, user capsule.User) {
	sendList(w, r, user.ID, a.UseCases.Journeys, func(item capsule.JourneySummary) (time.Time, string) {
		return item.CreatedAt, item.ID
	})
}

func (a API) handleRevokeJourney(w http.ResponseWriter, r *http.Request, user, id string) {
	var req *struct{}
	if !decode(w, r, &req) {
		return
	}
	if req == nil {
		fail(w, capsule.ErrInvalid)
		return
	}
	err := a.UseCases.RevokeJourney(r.Context(), user, id)
	send(w, http.StatusOK, idResponse{ID: id}, err)
}
