package transport

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"geotimecapsule/internal/capsule"
)

func parseListPage(r *http.Request) (*capsule.ListPage, error) {
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		return nil, capsule.ErrInvalid
	}
	if !q.Has("limit") && !q.Has("cursor") {
		return nil, nil
	}
	n, err := strconv.Atoi(q.Get("limit"))
	if err != nil || len(q["limit"]) != 1 || n < 1 || n > 50 {
		return nil, capsule.ErrInvalid
	}
	page := &capsule.ListPage{Limit: n}
	if !q.Has("cursor") {
		return page, nil
	}
	token := q.Get("cursor")
	if len(q["cursor"]) != 1 || len(token) > 128 {
		return nil, capsule.ErrInvalid
	}
	raw, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || base64.RawURLEncoding.EncodeToString(raw) != token {
		return nil, capsule.ErrInvalid
	}
	scope, key, _ := strings.Cut(string(raw), "|")
	stamp, id, _ := strings.Cut(key, "|")
	at, err := time.Parse(time.RFC3339Nano, stamp)
	if scope != r.URL.Path || err != nil || !capsule.ValidID(id) || at.Nanosecond()%1000 != 0 {
		return nil, capsule.ErrInvalid
	}
	page.At, page.ID = at, id
	return page, nil
}

func sendList[T any](w http.ResponseWriter, r *http.Request, user string,
	load func(context.Context, string, *capsule.ListPage) ([]T, error),
	key func(T) (time.Time, string),
) {
	page, err := parseListPage(r)
	if err != nil {
		fail(w, err)
		return
	}
	items, err := load(r.Context(), user, page)
	if err != nil || page == nil {
		send(w, http.StatusOK, items, err)
		return
	}
	var next *string
	if len(items) > page.Limit {
		items = items[:page.Limit]
		at, id := key(items[len(items)-1])
		raw := r.URL.Path + "|" + at.UTC().Format(time.RFC3339Nano) + "|" + id
		token := base64.RawURLEncoding.EncodeToString([]byte(raw))
		next = &token
	}
	reply(w, http.StatusOK, struct {
		Items []T     `json:"items"`
		Next  *string `json:"next_cursor"`
	}{items, next})
}
