package transport

import (
	"context"
	"strings"
	"testing"

	"geotimecapsule/internal/capsule"
)

func TestCommunityAccess(t *testing.T) {
	const id = "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	h := newTestAPI(&stubRepo{}, nil).Handler()
	for _, tc := range []struct {
		path, body string
		want       int
	}{
		{"/v1/profile", `{"display_name":"Alice","avatar":"star","profile_visibility":"friends"}`, 400},
		{"/v1/blocks/" + id + "/remove", `{"user":"other"}`, 400},
		{"/v1/operator/users/search", `{"username":"alice"}`, 404},
		{"/v1/operator/users/" + id + "/restriction", `{"restricted":true}`, 404},
		{"/v1/notices/" + id + "/read", `{"kind":"other"}`, 400},
		{"/v1/library/search", `{"folder":"sent","order":"oldest","user_id":"other"}`, 400},
		{"/v1/capsules/" + id + "/feedback", `{"reaction":"heart","sender":"other"}`, 400},
	} {
		r := doRequest(t, h, "POST", tc.path, "valid-token", tc.body)
		if r.Code != tc.want {
			t.Errorf("%s status %d want %d", tc.path, r.Code, tc.want)
		}
	}
	restricted := newTestAPI(&stubRepo{accountFn: func(context.Context, string, string, string) (capsule.User, error) {
		return capsule.User{ID: id, Username: "alice", Restricted: true}, nil
	}}, nil).Handler()
	for _, path := range []string{"/capsules", "/capsules/" + id + "/publish", "/capsules/" + id + "/uploads", "/invitations", "/invitations/" + id + "/publish", "/invitations/" + id + "/renew", "/journeys", "/meetups", "/meetups/" + id + "/uploads", "/meetups/" + id + "/seal", "/profile", "/friends", "/capsules/" + id + "/feedback"} {
		r := doRequest(t, restricted, "POST", "/v1"+path, "valid-token", "{}")
		if r.Code != 403 || !strings.Contains(r.Body.String(), "account_restricted") {
			t.Errorf("restriction skipped %s (%d)", path, r.Code)
		}
	}
	r := doRequest(t, restricted, "GET", "/v1/me", "valid-token", "")
	if r.Code != 200 || strings.Contains(r.Body.String(), "restricted") {
		t.Fatal("legacy me contract changed")
	}
}

func TestOperatorSearchRequiresExplicitUsername(t *testing.T) {
	api := newTestAPI(&stubRepo{}, nil)
	api.Verifier = stubVerifier{verifyFn: func(context.Context, string) (Identity, error) {
		return Identity{Username: "moderator", Subject: "sub", Issuer: "issuer", Operator: true}, nil
	}}
	h := api.Handler()
	for _, body := range []string{`{}`, `{"username":null}`, `null`} {
		r := doRequest(t, h, "POST", "/v1/operator/users/search", "valid-token", body)
		if r.Code != 400 {
			t.Errorf("body %s status %d, want 400", body, r.Code)
		}
	}
}
