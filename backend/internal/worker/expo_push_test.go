package worker

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"geotimecapsule/internal/capsule"
)

func TestExpoPushDeliver(t *testing.T) {
	for _, tc := range []struct {
		name      string
		kind      string
		ticket    string
		reply     string
		code      int
		want      capsule.NotificationResult
		wantError bool
	}{
		{name: "accepted", kind: capsule.EventPublished, reply: `{"data":[{"status":"ok","id":"ticket-one"}]}`, want: capsule.NotificationResult{Ticket: "ticket-one"}},
		{name: "receipt pending", ticket: "ticket-one", reply: `{"data":{}}`},
		{name: "receipt delivered", ticket: "ticket-one", reply: `{"data":{"ticket-one":{"status":"ok"}}}`, want: capsule.NotificationResult{Done: true}},
		{name: "unregistered", ticket: "ticket-one", reply: `{"data":{"ticket-one":{"status":"error","details":{"error":"DeviceNotRegistered"}}}}`, want: capsule.NotificationResult{Done: true, InvalidDevice: true}},
		{name: "rate limited", kind: capsule.EventTimeReached, code: http.StatusTooManyRequests, reply: `{}`, wantError: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodPost || r.Header.Get("Authorization") != "Bearer test" {
					t.Error("expected authorized POST")
				}
				if tc.ticket == "" {
					var body [1]struct {
						Channel string            `json:"channelId"`
						Tag     string            `json:"tag"`
						Data    map[string]string `json:"data"`
					}
					err := json.NewDecoder(r.Body).Decode(&body)
					channel := "new-capsules"
					if tc.kind == capsule.EventTimeReached {
						channel = "due-capsules"
					}
					if err != nil || r.URL.Path != "/send" || body[0].Channel != channel || body[0].Tag != channel+":capsule" ||
						body[0].Data["capsule_id"] != "capsule" || body[0].Data["recipient_id"] != "recipient" || len(body[0].Data) != 3 {
						t.Error("unexpected push channel or routing payload")
					}
				} else if r.URL.Path != "/getReceipts" {
					t.Error("accepted tickets should query receipts")
				}
				if tc.code != 0 {
					w.WriteHeader(tc.code)
				}
				_, _ = io.WriteString(w, tc.reply)
			}))
			defer server.Close()
			provider := ExpoPush{Endpoint: server.URL, Token: "test", Client: server.Client()}
			got, err := provider.Deliver(t.Context(), capsule.NotificationDelivery{
				CapsuleID: "capsule", RecipientID: "recipient", Token: "ExpoPushToken[test]", Ticket: tc.ticket, Kind: tc.kind,
			})
			if (err != nil) != tc.wantError || got != tc.want {
				t.Fatalf("got %#v, %v, want %#v, error=%t", got, err, tc.want, tc.wantError)
			}
		})
	}
}
