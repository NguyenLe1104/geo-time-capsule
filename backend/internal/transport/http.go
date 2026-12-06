package transport

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"geotimecapsule/internal/capsule"
	"geotimecapsule/internal/store"
	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/prometheus/client_golang/prometheus"
)

type API struct {
	Store    store.Postgres
	UseCases capsule.Service
	Verifier *oidc.IDTokenVerifier
}

type response struct {
	http.ResponseWriter
	status int
}

func (r *response) WriteHeader(status int) { r.status = status; r.ResponseWriter.WriteHeader(status) }

var latency = prometheus.NewHistogramVec(prometheus.HistogramOpts{Name: "capsule_http_request_duration_seconds", Help: "API request duration"}, []string{"route", "method"})
var requests = prometheus.NewCounterVec(prometheus.CounterOpts{Name: "capsule_http_requests_total", Help: "API requests by result"}, []string{"route", "result"})
var handlePattern = regexp.MustCompile("^[a-z0-9][a-z0-9_.-]{0,63}$")

func init() { prometheus.MustRegister(latency, requests) }

func (a API) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, map[string]string{"status": "ok"}) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		var ready bool
		err := a.Store.DB.QueryRow(r.Context(), "SELECT to_regclass('public.capsules') IS NOT NULL").Scan(&ready)
		if err != nil || !ready {
			reply(w, 503, map[string]string{"error": "database_unavailable"})
			return
		}
		reply(w, 200, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /v1/me", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) { reply(w, 200, user) }))
	mux.HandleFunc("GET /v1/recipients/{username}", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		name := strings.ToLower(r.PathValue("username"))
		if !handlePattern.MatchString(name) {
			fail(w, capsule.ErrInvalid)
			return
		}
		p, err := a.Store.Recipient(r.Context(), name)
		send(w, 200, p, err)
	}))
	mux.HandleFunc("POST /v1/capsules", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		var body struct {
			capsule.Draft
			Center coordinates `json:"center"`
		}
		if !decode(w, r, &body) {
			return
		}
		center, ok := body.Center.validate(w)
		if !ok {
			return
		}
		body.Draft.Center = center
		id, err := a.UseCases.Create(r.Context(), user.ID, body.Draft)
		send(w, 201, map[string]string{"id": id}, err)
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/uploads", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var body struct {
			Kind string `json:"kind"`
		}
		if !decode(w, r, &body) {
			return
		}
		file, err := a.UseCases.Upload(r.Context(), user, id, body.Kind)
		send(w, 200, file, err)
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/publish", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		err := a.UseCases.Publish(r.Context(), user, id)
		send(w, 200, map[string]string{"id": id}, err)
	}))
	mux.HandleFunc("POST /v1/discovery/nearby", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
		p, ok := point(w, r)
		if !ok {
			return
		}
		cards, err := a.UseCases.Nearby(r.Context(), user.ID, p)
		send(w, 200, cards, err)
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/radar", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		p, ok := point(w, r)
		if !ok {
			return
		}
		result, err := a.UseCases.Radar(r.Context(), user, id, p)
		send(w, 200, result, err)
	}))
	mux.HandleFunc("POST /v1/capsules/{id}/unlock", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		var body struct {
			coordinates
			AccuracyM  float64   `json:"accuracy_m"`
			ObservedAt time.Time `json:"observed_at"`
		}
		if !decode(w, r, &body) {
			return
		}
		location, ok := body.coordinates.validate(w)
		if !ok {
			return
		}
		sample := capsule.Sample{Point: location, AccuracyM: body.AccuracyM, ObservedAt: body.ObservedAt}
		result, err := a.UseCases.Unlock(r.Context(), user, id, sample)
		send(w, 200, result, err)
	}))
	mux.HandleFunc("GET /v1/capsules/{id}/content", a.withID(func(w http.ResponseWriter, r *http.Request, user, id string) {
		body, err := a.UseCases.Content(r.Context(), user, id)
		send(w, 200, body, err)
	}))
	mux.HandleFunc("GET /v1/passport", a.authorize(func(w http.ResponseWriter, r *http.Request, user capsule.User) {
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
		items, err := a.Store.Passport(r.Context(), user.ID, cursor)
		send(w, 200, items, err)
	}))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		out := &response{ResponseWriter: w, status: 200}
		start := time.Now()
		mux.ServeHTTP(out, r)
		route := r.Pattern
		if route == "" {
			route = "unmatched"
		}
		method := "other"
		if r.Method == "GET" || r.Method == "POST" {
			method = r.Method
		}
		latency.WithLabelValues(route, method).Observe(time.Since(start).Seconds())
		result := "ok"
		if out.status >= 500 {
			result = "server_error"
		} else if out.status >= 400 {
			result = "client_error"
		}
		requests.WithLabelValues(route, result).Inc()
	})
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
		if !ok || token == "" || len(token) > 8192 {
			reply(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		value, err := a.Verifier.Verify(r.Context(), token)
		if err != nil || value.Subject == "" {
			reply(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		var claims struct {
			Username string `json:"preferred_username"`
			Type     string `json:"typ"`
		}
		if err = value.Claims(&claims); err != nil || claims.Type != "Bearer" {
			reply(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		handle := strings.ToLower(claims.Username)
		if !handlePattern.MatchString(handle) {
			fail(w, capsule.ErrInvalid)
			return
		}
		user, err := a.Store.Account(r.Context(), value.Issuer, value.Subject, handle)
		if err != nil {
			fail(w, err)
			return
		}
		next(w, r, user)
	}
}

type coordinates struct {
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
}

func point(w http.ResponseWriter, r *http.Request) (capsule.Point, bool) {
	var body coordinates
	if !decode(w, r, &body) {
		return capsule.Point{}, false
	}
	return body.validate(w)
}

func (body coordinates) validate(w http.ResponseWriter) (capsule.Point, bool) {
	if body.Latitude == nil || body.Longitude == nil {
		fail(w, capsule.ErrInvalid)
		return capsule.Point{}, false
	}
	return capsule.Point{Latitude: *body.Latitude, Longitude: *body.Longitude}, true
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	reader := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024))
	reader.DisallowUnknownFields()
	if err := reader.Decode(v); err != nil {
		fail(w, capsule.ErrInvalid)
		return false
	}
	var trailing any
	if err := reader.Decode(&trailing); !errors.Is(err, io.EOF) {
		fail(w, capsule.ErrInvalid)
		return false
	}
	return true
}

var rejected = prometheus.NewCounterVec(prometheus.CounterOpts{Name: "capsule_unlock_denials_total", Help: "Unlock attempts rejected by the location and schedule rules"}, []string{"reason"})

func init() { prometheus.MustRegister(rejected) }

func fail(w http.ResponseWriter, err error) {
	for _, rule := range []struct {
		err    error
		status int
	}{
		{capsule.ErrMissing, 404}, {capsule.ErrInvalid, 400}, {capsule.ErrConflict, 409}, {capsule.ErrLocked, 403},
		{capsule.ErrEarly, 409}, {capsule.ErrOutside, 422}, {capsule.ErrLocation, 422}, {capsule.ErrMedia, 422},
	} {
		if errors.Is(err, rule.err) {
			if errors.Is(rule.err, capsule.ErrEarly) || errors.Is(rule.err, capsule.ErrOutside) || errors.Is(rule.err, capsule.ErrLocation) {
				rejected.WithLabelValues(rule.err.Error()).Inc()
			}
			reply(w, rule.status, map[string]string{"error": rule.err.Error()})
			return
		}
	}
	slog.Error("request failed", "type", fmt.Sprintf("%T", err))
	reply(w, 500, map[string]string{"error": "internal_error"})
}

func send(w http.ResponseWriter, status int, v any, err error) {
	if err != nil {
		fail(w, err)
		return
	}
	reply(w, status, v)
}

func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
