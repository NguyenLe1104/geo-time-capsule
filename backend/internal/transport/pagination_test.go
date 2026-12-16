package transport

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"geotimecapsule/internal/capsule"
)

func TestInboxPages(t *testing.T) {
	at := time.Date(2026, 12, 16, 14, 0, 0, 123456000, time.UTC)
	rows := []capsule.InboxItem{
		{CapsuleID: "43369eb0-be53-432e-9ce1-cc8a5aba9f01", UnlockAt: at},
		{CapsuleID: "43369eb0-be53-432e-9ce1-cc8a5aba9f02", UnlockAt: at},
	}
	repo := &stubRepo{inboxFn: func(context.Context, string) ([]capsule.InboxItem, error) {
		return rows, nil
	}}
	h := newTestAPI(repo, stubReadiness{}).Handler()
	for _, query := range []string{"limit=0", "limit=-1", "limit=51", "limit=1&limit=2", "limit=foo", "cursor=x", "limit=1&cursor=", "limit=2&cursor=bad", "limit=2&cursor=x&cursor=y", "limit=2&cursor=%ZZ"} {
		rec := doRequest(t, h, http.MethodGet, "/v1/inbox?"+query, "valid-token", "")
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s returned %d", query, rec.Code)
		}
	}
	rec := doRequest(t, h, http.MethodGet, "/v1/inbox?limit=1", "valid-token", "")
	var first struct {
		Items []capsule.InboxItem
		Next  string `json:"next_cursor"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &first); err != nil || len(first.Items) != 1 || first.Items[0].CapsuleID != rows[0].CapsuleID || first.Next == "" {
		t.Fatalf("expected one item and a cursor, got %s", rec.Body)
	}
	rows = nil
	rec = doRequest(t, h, http.MethodGet, "/v1/inbox?limit=1&cursor="+first.Next, "valid-token", "")
	if rec.Code != http.StatusOK || rec.Body.String() != "{\"items\":[],\"next_cursor\":null}\n" {
		t.Fatalf("expected empty last page, got %s", rec.Body)
	}
}
