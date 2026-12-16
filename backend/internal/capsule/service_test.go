package capsule

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type fakeRepo struct {
	Repository
	accountFn    func(ctx context.Context, issuer, subject, username string) (User, error)
	recipientFn  func(ctx context.Context, username string) (User, error)
	saveDraftFn  func(ctx context.Context, owner string, draft Draft) error
	attachmentFn func(ctx context.Context, owner, id, kind string) (Attachment, error)
	draftMediaFn func(ctx context.Context, owner, id string) ([]Attachment, bool, error)
	publishFn    func(ctx context.Context, owner, id string, validated []Attachment) error
	nearbyFn     func(ctx context.Context, user string, point Point, candidates []string) ([]Card, error)
	radarFn      func(ctx context.Context, user, id string, point Point) (Radar, error)
	unlockFn     func(ctx context.Context, user, id string, sample Sample, check func(time.Time, time.Time, float64, int, Sample) error) (Unlock, error)
	contentFn    func(ctx context.Context, user, id string) (Content, []Attachment, error)
	passportFn   func(ctx context.Context, user string, cursor *Unlock) ([]Entry, error)
}

func (f *fakeRepo) Account(ctx context.Context, issuer, subject, username string) (User, error) {
	return f.accountFn(ctx, issuer, subject, username)
}

func (f *fakeRepo) Recipient(ctx context.Context, username string) (User, error) {
	return f.recipientFn(ctx, username)
}

func (f *fakeRepo) SaveDraft(ctx context.Context, owner string, draft Draft) error {
	return f.saveDraftFn(ctx, owner, draft)
}

func (f *fakeRepo) Attachment(ctx context.Context, owner, id, kind string) (Attachment, error) {
	return f.attachmentFn(ctx, owner, id, kind)
}

func (f *fakeRepo) DraftAttachments(ctx context.Context, owner, id string) ([]Attachment, bool, error) {
	return f.draftMediaFn(ctx, owner, id)
}

func (f *fakeRepo) Publish(ctx context.Context, owner, id, _ string, validated []Attachment) error {
	return f.publishFn(ctx, owner, id, validated)
}

func (f *fakeRepo) Nearby(ctx context.Context, user string, point Point, candidates []string) ([]Card, error) {
	return f.nearbyFn(ctx, user, point, candidates)
}

func (f *fakeRepo) Radar(ctx context.Context, user, id string, point Point) (Radar, error) {
	return f.radarFn(ctx, user, id, point)
}

func (f *fakeRepo) Unlock(ctx context.Context, user, id string, sample Sample, check func(time.Time, time.Time, float64, int, Sample) error) (Unlock, error) {
	return f.unlockFn(ctx, user, id, sample, check)
}

func (f *fakeRepo) Content(ctx context.Context, user, id string) (Content, []Attachment, error) {
	return f.contentFn(ctx, user, id)
}

func (f *fakeRepo) Inbox(context.Context, string, *ListPage) ([]InboxItem, error) {
	return nil, nil
}

func (f *fakeRepo) Passport(ctx context.Context, user string, cursor *Unlock) ([]Entry, error) {
	return f.passportFn(ctx, user, cursor)
}

type fakeObjects struct {
	uploadFn   func(ctx context.Context, attachment Attachment) (Upload, error)
	validateFn func(ctx context.Context, attachment Attachment) (string, error)
	readFn     func(ctx context.Context, attachment Attachment) (string, error)
}

func (f *fakeObjects) Upload(ctx context.Context, a Attachment) (Upload, error) {
	return f.uploadFn(ctx, a)
}

func (f *fakeObjects) Validate(ctx context.Context, a Attachment) (string, error) {
	return f.validateFn(ctx, a)
}

func (f *fakeObjects) Read(ctx context.Context, a Attachment) (string, error) {
	return f.readFn(ctx, a)
}

type fakeGeo struct {
	candidatesFn func(ctx context.Context, point Point) ([]string, error)
}

func (f *fakeGeo) Candidates(ctx context.Context, point Point) ([]string, error) {
	return f.candidatesFn(ctx, point)
}

func TestServiceAccountAndRecipient(t *testing.T) {
	ctx := t.Context()
	var gotHandle string
	svc := Service{
		Repo: &fakeRepo{
			accountFn: func(_ context.Context, issuer, subject, username string) (User, error) {
				gotHandle = username
				return User{ID: "43369eb0-be53-432e-9ce1-cc8a5aba9f01", Username: username}, nil
			},
			recipientFn: func(_ context.Context, username string) (User, error) {
				return User{ID: "43369eb0-be53-432e-9ce1-cc8a5aba9f02", Username: username}, nil
			},
		},
	}

	user, err := svc.Account(ctx, "https://issuer.test", "sub-1", "Alice")
	if err != nil || user.Username != "alice" || gotHandle != "alice" {
		t.Fatalf("Account() = (%+v, %v), want lowercase alice", user, err)
	}
	if _, err := svc.Account(ctx, "", "sub-1", "alice"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("empty issuer err = %v, want ErrInvalid", err)
	}
	if _, err := svc.Account(ctx, "https://issuer.test", "sub-1", "_bad"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("bad handle err = %v, want ErrInvalid", err)
	}

	recipient, err := svc.Recipient(ctx, "Bob")
	if err != nil || recipient.Username != "bob" {
		t.Fatalf("Recipient() = (%+v, %v), want bob", recipient, err)
	}
	if _, err := svc.Recipient(ctx, "bad handle!"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("bad recipient err = %v, want ErrInvalid", err)
	}
}

func TestServiceCreate(t *testing.T) {
	ctx := t.Context()
	unlockAt := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	recipientID := "43369eb0-be53-432e-9ce1-cc8a5aba9f02"
	validDraft := Draft{
		Title:         "  Sunset note  ",
		Message:       "  See you next year  ",
		Visibility:    VisibilityPublic,
		DiscoveryMode: DiscoveryPin,
		Center:        Point{Latitude: 16.06, Longitude: 108.22},
		RadiusM:       100,
		UnlockAt:      unlockAt,
	}

	for _, tc := range []struct {
		name    string
		mutate  func(*Draft)
		wantErr error
	}{
		{"valid public draft generates id", func(*Draft) {}, nil},
		{"valid private radar draft", func(d *Draft) {
			d.Visibility = VisibilityPrivate
			d.RecipientID = recipientID
			d.DiscoveryMode = DiscoveryRadar
		}, nil},
		{"blank title rejected", func(d *Draft) { d.Title = "   " }, ErrInvalid},
		{"title over 100 runes rejected", func(d *Draft) { d.Title = strings.Repeat("a", 101) }, ErrInvalid},
		{"message over 4000 runes rejected", func(d *Draft) { d.Message = strings.Repeat("a", 4001) }, ErrInvalid},
		{"radius below 20 rejected", func(d *Draft) { d.RadiusM = 19 }, ErrInvalid},
		{"radius above 500 rejected", func(d *Draft) { d.RadiusM = 501 }, ErrInvalid},
		{"private without recipient rejected", func(d *Draft) { d.Visibility = VisibilityPrivate }, ErrInvalid},
		{"public with recipient rejected", func(d *Draft) { d.RecipientID = recipientID }, ErrInvalid},
		{"unknown discovery mode rejected", func(d *Draft) { d.DiscoveryMode = "beacon" }, ErrInvalid},
		{"zero unlock_at rejected", func(d *Draft) { d.UnlockAt = time.Time{} }, ErrInvalid},
		{"invalid explicit id rejected", func(d *Draft) { d.ID = "not-a-uuid" }, ErrInvalid},
	} {
		t.Run(tc.name, func(t *testing.T) {
			draft := validDraft
			tc.mutate(&draft)
			var saved Draft
			svc := Service{
				Repo: &fakeRepo{
					saveDraftFn: func(_ context.Context, _ string, d Draft) error {
						saved = d
						return nil
					},
				},
			}
			id, err := svc.Create(ctx, "43369eb0-be53-432e-9ce1-cc8a5aba9f01", draft)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("Create() err = %v, want %v", err, tc.wantErr)
			}
			if tc.wantErr == nil {
				if !ValidID(id) || saved.Title != "Sunset note" || saved.Message != "See you next year" {
					t.Fatalf("saved draft = %+v (id=%q)", saved, id)
				}
			}
		})
	}
}

func TestServiceUpload(t *testing.T) {
	ctx := t.Context()
	svc := Service{
		Repo: &fakeRepo{
			attachmentFn: func(_ context.Context, _, _, kind string) (Attachment, error) {
				return Attachment{ID: "att-1", Kind: kind, Key: "capsules/c/att-1"}, nil
			},
		},
		Objects: &fakeObjects{
			uploadFn: func(_ context.Context, a Attachment) (Upload, error) {
				return Upload{URL: "https://s3.local/" + a.Key, Fields: map[string]string{"key": a.Key}}, nil
			},
		},
	}

	if _, err := svc.Upload(ctx, "u1", "c1", "video"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("invalid media kind err = %v, want ErrInvalid", err)
	}
	ticket, err := svc.Upload(ctx, "u1", "c1", MediaPhoto)
	if err != nil || ticket.URL != "https://s3.local/capsules/c/att-1" {
		t.Fatalf("Upload() = (%+v, %v)", ticket, err)
	}
}

func TestServicePublish(t *testing.T) {
	ctx := t.Context()

	t.Run("validates media and pins versions", func(t *testing.T) {
		var published []Attachment
		svc := Service{
			Repo: &fakeRepo{
				draftMediaFn: func(_ context.Context, _, _ string) ([]Attachment, bool, error) {
					return []Attachment{{ID: "m1", Kind: MediaPhoto, Key: "k1"}}, false, nil
				},
				publishFn: func(_ context.Context, _, _ string, validated []Attachment) error {
					published = validated
					return nil
				},
			},
			Objects: &fakeObjects{
				validateFn: func(_ context.Context, _ Attachment) (string, error) { return "v-42", nil },
			},
		}
		if err := svc.Publish(ctx, "u1", "c1"); err != nil {
			t.Fatalf("Publish() err = %v", err)
		}
		if len(published) != 1 || published[0].Version != "v-42" {
			t.Fatalf("published = %+v", published)
		}
	})

	t.Run("already sealed returns nil without touching storage", func(t *testing.T) {
		calledValidate := false
		svc := Service{
			Repo: &fakeRepo{
				draftMediaFn: func(_ context.Context, _, _ string) ([]Attachment, bool, error) {
					return nil, true, nil
				},
			},
			Objects: &fakeObjects{
				validateFn: func(_ context.Context, _ Attachment) (string, error) {
					calledValidate = true
					return "", nil
				},
			},
		}
		if err := svc.Publish(ctx, "u1", "c1"); err != nil || calledValidate {
			t.Fatalf("Publish sealed: err=%v calledValidate=%v", err, calledValidate)
		}
	})

	t.Run("invalid media aborts publish", func(t *testing.T) {
		calledPublish := false
		svc := Service{
			Repo: &fakeRepo{
				draftMediaFn: func(_ context.Context, _, _ string) ([]Attachment, bool, error) {
					return []Attachment{{ID: "m1", Kind: MediaAudio, Key: "k1"}}, false, nil
				},
				publishFn: func(_ context.Context, _, _ string, _ []Attachment) error {
					calledPublish = true
					return nil
				},
			},
			Objects: &fakeObjects{
				validateFn: func(_ context.Context, _ Attachment) (string, error) { return "", ErrMedia },
			},
		}
		if err := svc.Publish(ctx, "u1", "c1"); !errors.Is(err, ErrMedia) || calledPublish {
			t.Fatalf("Publish invalid media: err=%v calledPublish=%v", err, calledPublish)
		}
	})
}

func TestServiceNearbyFallback(t *testing.T) {
	ctx := t.Context()
	origin := Point{Latitude: 16.06, Longitude: 108.22}

	t.Run("uses nil candidates when redis geo fails", func(t *testing.T) {
		gotCandidates := []string{"unexpected"}
		svc := Service{
			Repo: &fakeRepo{
				nearbyFn: func(_ context.Context, _ string, _ Point, candidates []string) ([]Card, error) {
					gotCandidates = candidates
					return nil, nil
				},
			},
			Geo: &fakeGeo{
				candidatesFn: func(_ context.Context, _ Point) ([]string, error) {
					return nil, errors.New("redis down")
				},
			},
		}
		cards, err := svc.Nearby(ctx, "u1", origin)
		if err != nil {
			t.Fatalf("Nearby() err = %v", err)
		}
		if gotCandidates != nil {
			t.Fatalf("expected nil candidates for PostGIS fallback, got %v", gotCandidates)
		}
		if cards == nil || len(cards) != 0 {
			t.Fatalf("expected non-nil empty slice, got %#v", cards)
		}
	})

	t.Run("rejects invalid point", func(t *testing.T) {
		svc := Service{}
		if _, err := svc.Nearby(ctx, "u1", Point{Latitude: 120, Longitude: 0}); !errors.Is(err, ErrInvalid) {
			t.Fatalf("Nearby invalid point err = %v, want ErrInvalid", err)
		}
	})
}

func TestServiceContentAndPassport(t *testing.T) {
	ctx := t.Context()
	validID := "43369eb0-be53-432e-9ce1-cc8a5aba9f01"
	ts := time.Date(2026, 6, 1, 9, 0, 0, 0, time.UTC)

	svc := Service{
		Repo: &fakeRepo{
			contentFn: func(_ context.Context, _, _ string) (Content, []Attachment, error) {
				return Content{Title: "Hi", Message: "Secret"}, []Attachment{
					{Kind: MediaPhoto, Key: "p1", Version: "v1"},
					{Kind: MediaAudio, Key: "a1", Version: "v2"},
				}, nil
			},
			passportFn: func(_ context.Context, _ string, _ *Unlock) ([]Entry, error) {
				return nil, nil
			},
		},
		Objects: &fakeObjects{
			readFn: func(_ context.Context, a Attachment) (string, error) {
				return "https://signed.local/" + a.Key + "?v=" + a.Version, nil
			},
		},
	}

	body, err := svc.Content(ctx, "u1", validID)
	if err != nil {
		t.Fatalf("Content() err = %v", err)
	}
	if body.Photo != "https://signed.local/p1?v=v1" || body.Audio != "https://signed.local/a1?v=v2" {
		t.Fatalf("unexpected signed media URLs: %+v", body)
	}

	if _, err := svc.Passport(ctx, "u1", &Unlock{CapsuleID: "bad", UnlockedAt: ts}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("invalid passport cursor err = %v, want ErrInvalid", err)
	}
	entries, err := svc.Passport(ctx, "u1", &Unlock{CapsuleID: validID, UnlockedAt: ts})
	if err != nil || entries == nil {
		t.Fatalf("Passport() = (%#v, %v), want non-nil empty slice", entries, err)
	}
}
