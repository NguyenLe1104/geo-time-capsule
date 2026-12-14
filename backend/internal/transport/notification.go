package transport

import (
	"net/http"

	"geotimecapsule/internal/capsule"
)

func (a API) handleNotificationDevice(w http.ResponseWriter, r *http.Request, user capsule.User) {
	var req struct {
		Token       string `json:"token"`
		NewCapsules *bool  `json:"new_capsules"`
		DueCapsules *bool  `json:"due_capsules"`
	}
	if !decode(w, r, &req) {
		return
	}
	if req.NewCapsules == nil || req.DueCapsules == nil {
		fail(w, capsule.ErrInvalid)
		return
	}
	err := a.UseCases.SetNotificationDevice(r.Context(), user.ID, capsule.NotificationDevice{
		Token: req.Token, NewCapsules: *req.NewCapsules, DueCapsules: *req.DueCapsules,
	})
	send(w, http.StatusOK, statusResponse{Status: "ok"}, err)
}
