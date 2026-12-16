package transport

import (
	"context"
	"geotimecapsule/internal/capsule"
	"net/http"
	"strings"
	"testing"
)

func TestSafetyEndpoints(t *testing.T) {
	api := newTestAPI(&stubRepo{}, nil)
	api.SupportEmail = "help@example.test"
	h := api.Handler()
	const path = "/v1/capsules/43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	for _, tc := range []struct {
		method, path, token, body string
		want                      int
	}{
		{"POST", path + "/report", "", `{"reason":"spam"}`, 401},
		{"POST", path + "/report", "valid-token", `{"reason":"email"}`, 400},
		{"POST", path + "/block", "valid-token", `{"sender":"bob"}`, 400},
		{"GET", "/v1/operator/reports", "valid-token", "", 404},
		{"POST", "/v1/account/deletion", "valid-token", `{"confirm":"no"}`, 400},
		{"POST", "/v1/account/deletion", "valid-token", `{"confirm":"DELETE","user_id":"bob"}`, 400},
		{"POST", "/v1/diagnostics/crash", "valid-token", `{"message":"private"}`, 400},
		{"POST", "/v1/diagnostics/crash", "valid-token", "{}", 200},
	} {
		r := doRequest(t, h, tc.method, tc.path, tc.token, tc.body)
		if r.Code != tc.want {
			t.Errorf("%s: %d", tc.path, r.Code)
		}
	}
	for _, path := range []string{"/privacy", "/support", "/delete-account"} {
		r := doRequest(t, h, http.MethodGet, path, "", "")
		if r.Code != 200 || !strings.Contains(r.Body.String(), "mailto:help@example.test") || r.Header().Get("Content-Security-Policy") == "" {
			t.Errorf("invalid page %s", path)
		}
	}
}

type safetyRepo struct {
	*stubRepo
	caller string
}

func (s *safetyRepo) RequestDeletion(_ context.Context, user string, _ []byte) error {
	s.caller = user
	return nil
}
func (s *safetyRepo) Reports(_ context.Context) ([]capsule.Report, error) {
	return []capsule.Report{}, nil
}

func TestSafetyIdentity(t *testing.T) {
	api := newTestAPI(&stubRepo{}, nil)
	repo := &safetyRepo{stubRepo: &stubRepo{}}
	api.UseCases.Repo = repo
	api.Verifier = stubVerifier{verifyFn: func(context.Context, string) (Identity, error) {
		return Identity{Username: "moderator", Subject: "sub", Issuer: "issuer", Operator: true}, nil
	}}
	h := api.Handler()
	if r := doRequest(t, h, "GET", "/v1/operator/reports", "valid-token", ""); r.Code != 200 || strings.TrimSpace(r.Body.String()) != "[]" {
		t.Fatal("operator rejected")
	}
	if r := doRequest(t, h, "POST", "/v1/account/deletion", "valid-token", `{"confirm":"DELETE"}`); r.Code != 202 || repo.caller != "43369eb0-be53-432e-9ce1-cc8a5aba9f01" {
		t.Fatal("wrong account")
	}
}
