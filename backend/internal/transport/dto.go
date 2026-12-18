package transport

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"time"

	"geotimecapsule/internal/capsule"
)

type statusResponse struct {
	Status string `json:"status"`
}

type errorResponse struct {
	Error string `json:"error"`
}

type idResponse struct {
	ID string `json:"id"`
}

type coordinates struct {
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
}

func (c coordinates) validate(w http.ResponseWriter) (capsule.Point, bool) {
	if c.Latitude == nil || c.Longitude == nil {
		fail(w, capsule.ErrInvalid)
		return capsule.Point{}, false
	}
	return capsule.Point{Latitude: *c.Latitude, Longitude: *c.Longitude}, true
}

type createDraftRequest struct {
	ID            string      `json:"id"`
	Title         string      `json:"title"`
	Message       string      `json:"message"`
	Visibility    string      `json:"visibility"`
	RecipientID   string      `json:"recipient_id"`
	DiscoveryMode string      `json:"discovery_mode"`
	Center        coordinates `json:"center"`
	RadiusM       int         `json:"radius_m"`
	UnlockAt      time.Time   `json:"unlock_at"`
}

func (req createDraftRequest) toDraft(w http.ResponseWriter) (capsule.Draft, bool) {
	center, ok := req.Center.validate(w)
	if !ok {
		return capsule.Draft{}, false
	}
	return capsule.Draft{
		ID:            req.ID,
		Title:         req.Title,
		Message:       req.Message,
		Visibility:    req.Visibility,
		RecipientID:   req.RecipientID,
		DiscoveryMode: req.DiscoveryMode,
		Center:        center,
		RadiusM:       req.RadiusM,
		UnlockAt:      req.UnlockAt,
	}, true
}

type uploadTicketRequest struct {
	Kind string `json:"kind"`
}

type unlockRequest struct {
	coordinates
	AccuracyM  float64   `json:"accuracy_m"`
	ObservedAt time.Time `json:"observed_at"`
}

func (req unlockRequest) toSample(w http.ResponseWriter) (capsule.Sample, bool) {
	location, ok := req.coordinates.validate(w)
	if !ok {
		return capsule.Sample{}, false
	}
	return capsule.Sample{
		Point:      location,
		AccuracyM:  req.AccuracyM,
		ObservedAt: req.ObservedAt,
	}, true
}

func point(w http.ResponseWriter, r *http.Request) (capsule.Point, bool) {
	var body coordinates
	if !decode(w, r, &body) {
		return capsule.Point{}, false
	}
	return body.validate(w)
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

func fail(w http.ResponseWriter, err error) {
	for _, rule := range []struct {
		err    error
		status int
	}{
		{capsule.ErrMissing, http.StatusNotFound},
		{capsule.ErrRateLimited, http.StatusTooManyRequests},
		{capsule.ErrAccountDeleted, http.StatusForbidden},
		{capsule.ErrRestricted, http.StatusForbidden},
		{capsule.ErrInvalid, http.StatusBadRequest},
		{capsule.ErrConflict, http.StatusConflict},
		{capsule.ErrLocked, http.StatusForbidden},
		{capsule.ErrEarly, http.StatusConflict},
		{capsule.ErrOutside, http.StatusUnprocessableEntity},
		{capsule.ErrLocation, http.StatusUnprocessableEntity},
		{capsule.ErrMedia, http.StatusUnprocessableEntity},
		{capsule.ErrInviteExpired, http.StatusGone},
		{capsule.ErrInviteRevoked, http.StatusGone},
		{capsule.ErrInviteRecipient, http.StatusConflict},
		{capsule.ErrJourneyFull, http.StatusConflict},
		{capsule.ErrJourneyOverlap, http.StatusBadRequest},
		{capsule.ErrMeetupExpired, http.StatusGone},
		{capsule.ErrMeetupNotReady, http.StatusConflict},
		{capsule.ErrMeetupSamePoint, http.StatusConflict},
	} {
		if errors.Is(err, rule.err) {
			if errors.Is(rule.err, capsule.ErrEarly) || errors.Is(rule.err, capsule.ErrOutside) || errors.Is(rule.err, capsule.ErrLocation) {
				rejected.WithLabelValues(rule.err.Error()).Inc()
			}
			reply(w, rule.status, errorResponse{Error: rule.err.Error()})
			return
		}
	}
	slog.Error("request failed", "type", fmt.Sprintf("%T", err))
	reply(w, http.StatusInternalServerError, errorResponse{Error: "internal_error"})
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
