package transport

import (
	"context"
	"net/http"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/prometheus/client_golang/prometheus"
)

type ReadinessChecker interface {
	Ready(ctx context.Context) error
}

type API struct {
	UseCases     capsule.Service
	Verifier     TokenVerifier
	Readiness    ReadinessChecker
	SupportEmail string
	WebIssuer    string
}

type response struct {
	http.ResponseWriter
	status int
}

func (r *response) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

var (
	latency = prometheus.NewHistogramVec(prometheus.HistogramOpts{
		Name: "capsule_http_request_duration_seconds",
		Help: "API request duration",
	}, []string{"route", "method"})
	requests = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "capsule_http_requests_total",
		Help: "API requests by result",
	}, []string{"route", "result"})
	rejected = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "capsule_unlock_denials_total",
		Help: "Unlock attempts rejected by the location and schedule rules",
	}, []string{"reason"})
)

func init() {
	prometheus.MustRegister(latency, requests, rejected)
}

func (a API) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", a.handleLive)
	mux.HandleFunc("GET /readyz", a.handleReady)
	mux.HandleFunc("GET /invite", handleInvitationPage)
	mux.HandleFunc("GET /invite.js", handleInvitationScript)
	a.registerSafety(mux)
	a.registerCommunity(mux)
	mux.HandleFunc("GET /v1/me", a.authorize(a.handleMe))
	mux.HandleFunc("GET /v1/recipients/{username}", a.authorize(a.handleRecipient))
	mux.HandleFunc("POST /v1/capsules", a.authorize(a.handleCreateDraft))
	mux.HandleFunc("POST /v1/capsules/{id}/uploads", a.withID(a.handleUpload))
	mux.HandleFunc("POST /v1/capsules/{id}/publish", a.withID(a.handlePublish))
	mux.HandleFunc("GET /v1/capsules/{id}/send-state", a.withID(a.handleSendState))
	mux.HandleFunc("POST /v1/capsules/{id}/discard", a.withID(a.handleDiscardDraft))
	mux.HandleFunc("POST /v1/discovery/nearby", a.authorize(a.handleNearby))
	mux.HandleFunc("POST /v1/capsules/{id}/radar", a.withID(a.handleRadar))
	mux.HandleFunc("POST /v1/capsules/{id}/unlock", a.withID(a.handleUnlock))
	mux.HandleFunc("GET /v1/capsules/{id}/opening", a.withID(a.handleOpening))
	mux.HandleFunc("GET /v1/capsules/{id}/content", a.withID(a.handleContent))
	mux.HandleFunc("GET /v1/inbox", a.authorize(a.handleInbox))
	mux.HandleFunc("POST /v1/journeys", a.authorize(a.handleCreateJourney))
	mux.HandleFunc("GET /v1/journeys", a.authorize(a.handleJourneys))
	mux.HandleFunc("POST /v1/journeys/{id}/revoke", a.withID(a.handleRevokeJourney))
	mux.HandleFunc("GET /v1/passport/meetups", a.authorize(a.handleMeetupMemories))
	mux.HandleFunc("POST /v1/meetups/{id}/uploads", a.withID(a.handleMeetupUpload))
	mux.HandleFunc("GET /v1/meetups", a.authorize(a.handleMeetups))
	mux.HandleFunc("POST /v1/meetups", a.authorize(a.handleCreateMeetup))
	mux.HandleFunc("GET /v1/meetups/{id}", a.withID(a.handleMeetup))
	mux.HandleFunc("POST /v1/meetups/{id}/accept", a.withID(a.handleAcceptMeetup))
	mux.HandleFunc("POST /v1/meetups/{id}/seal", a.withID(a.handleSealMeetup))
	mux.HandleFunc("POST /v1/meetups/{id}/visit", a.withID(a.handleVisitMeetup))
	mux.HandleFunc("POST /v1/notification-device", a.authorize(a.handleNotificationDevice))
	mux.HandleFunc("GET /v1/sent", a.authorize(a.handleSent))
	mux.HandleFunc("GET /v1/invitations", a.authorize(a.handleInvitations))
	mux.HandleFunc("POST /v1/invitations", a.authorize(a.handleCreateInvitation))
	mux.HandleFunc("POST /v1/invitations/claim", a.authorize(a.handleClaimInvitation))
	mux.HandleFunc("POST /v1/invitations/{id}/revoke", a.withID(a.handleRevokeInvitation))
	mux.HandleFunc("POST /v1/invitations/{id}/renew", a.withID(a.handleRenewInvitation))
	mux.HandleFunc("POST /v1/invitations/{id}/publish", a.withID(a.handlePublishInvitation))
	mux.HandleFunc("GET /v1/passport", a.authorize(a.handlePassport))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		out := &response{ResponseWriter: w, status: http.StatusOK}
		start := time.Now()
		mux.ServeHTTP(out, r)

		route := r.Pattern
		if route == "" {
			route = "unmatched"
		}
		method := "other"
		if r.Method == http.MethodGet || r.Method == http.MethodPost {
			method = r.Method
		}
		latency.WithLabelValues(route, method).Observe(time.Since(start).Seconds())

		result := "ok"
		if out.status >= http.StatusInternalServerError {
			result = "server_error"
		} else if out.status >= http.StatusBadRequest {
			result = "client_error"
		}
		requests.WithLabelValues(route, result).Inc()
	})
}
