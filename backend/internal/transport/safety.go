package transport

import (
	"context"
	"geotimecapsule/internal/capsule"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"net/http"
)

type operatorKey struct{}

func operator(ctx context.Context) bool { return ctx.Value(operatorKey{}) == true }

var crashes = promauto.NewCounter(prometheus.CounterOpts{Name: "capsule_mobile_render_errors_total", Help: "Reports from signed-in mobile error boundaries"})

func (a API) registerSafety(mux *http.ServeMux) {
	mux.HandleFunc("GET /delete-account.js", handleDeletionScript)
	for _, path := range []string{"/privacy", "/support", "/delete-account"} {
		mux.HandleFunc("GET "+path, a.publicPage)
	}
	// The opaque client receipt can confirm a committed deletion after logout.
	mux.HandleFunc("POST /v1/account/deletion/receipt", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Receipt string `json:"receipt"`
		}
		if !decode(w, r, &req) {
			return
		}
		confirmed, err := a.UseCases.DeletionConfirmed(r.Context(), req.Receipt)
		send(w, http.StatusOK, struct {
			Confirmed bool `json:"confirmed"`
		}{confirmed}, err)
	})
	mux.HandleFunc("POST /v1/account/deletion", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		var req struct {
			Confirm string `json:"confirm"`
			Receipt string `json:"receipt"`
		}
		if !decode(w, r, &req) {
			return
		}
		send(w, http.StatusAccepted, statusResponse{"pending"}, a.UseCases.RequestDeletion(r.Context(), user.ID, req.Confirm, req.Receipt))
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/report", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var req struct {
			Reason string `json:"reason"`
		}
		if !decode(w, r, &req) {
			return
		}
		send(w, http.StatusOK, statusResponse{"ok"}, a.UseCases.ReportCapsule(r.Context(), user, id, req.Reason))
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/block", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		if !decode(w, r, &struct{}{}) {
			return
		}
		send(w, http.StatusOK, statusResponse{"ok"}, a.UseCases.BlockSender(r.Context(), user, id))
	}))
	mux.HandleFunc("GET /v1/operator/reports", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		reports, err := a.UseCases.Reports(r.Context(), operator(r.Context()))
		send(w, http.StatusOK, reports, err)
	}))
	mux.HandleFunc("POST /v1/operator/reports/{id}/resolve", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		if !operator(r.Context()) {
			fail(w, capsule.ErrMissing)
			return
		}
		var req struct {
			Decision string `json:"decision"`
		}
		if !decode(w, r, &req) {
			return
		}
		send(w, http.StatusOK, statusResponse{"ok"}, a.UseCases.ResolveReport(r.Context(), operator(r.Context()), user, id, req.Decision))
	}))
	mux.HandleFunc("POST /v1/diagnostics/crash", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		if !decode(w, r, &struct{}{}) {
			return
		}
		crashes.Inc()
		reply(w, http.StatusOK, statusResponse{"ok"})
	}))
}
