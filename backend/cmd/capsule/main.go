package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"geotimecapsule/internal/capsule"
	"geotimecapsule/internal/store"
	"geotimecapsule/internal/transport"
	"geotimecapsule/internal/worker"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/redis/go-redis/v9"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)))
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	if len(os.Args) != 2 {
		slog.Error("expected mode api, worker, migrate, init-s3 or seed")
		os.Exit(2)
	}
	var mode string
	switch os.Args[1] {
	case "api":
		mode = "api"
	case "worker":
		mode = "worker"
	case "migrate":
		mode = "migrate"
	case "init-s3":
		mode = "init-s3"
	case "seed":
		mode = "seed"
	default:
		slog.Error("process failed", "error", errors.New("unknown mode"))
		os.Exit(1)
	}
	if err := run(ctx, mode); err != nil {
		slog.Error("process failed", "mode", mode, "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, mode string) error {
	if mode == "init-s3" {
		s, err := storage(ctx)
		if err != nil {
			return err
		}
		for range 40 {
			attempt, cancel := context.WithTimeout(ctx, 3*time.Second)
			err = s.Initialize(attempt)
			cancel()
			if err == nil {
				return nil
			}
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Second):
			}
		}
		return err
	}
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer pool.Close()
	db := store.Postgres{DB: pool}
	switch mode {
	case "migrate":
		return db.Migrate(ctx)
	case "seed":
		return seed(ctx, db)
	}
	redisOptions, err := redis.ParseURL(value("REDIS_GEO_URL", "redis://localhost:6379/0"))
	if err != nil {
		return err
	}
	if mode == "api" {
		// Honor the GEO lookup budget on socket I/O so PostGIS can take over promptly.
		redisOptions.ContextTimeoutEnabled = true
		// Each request can fall back to the database instead of retrying an optional cache.
		redisOptions.DialerRetries = 1
		redisOptions.MaxRetries = -1
	}
	cache := redis.NewClient(redisOptions)
	defer func() { _ = cache.Close() }()
	geo := store.RedisGeo{Redis: cache}
	metrics := serve(ctx, ":9090", promhttp.Handler())
	defer func() { _ = metrics.Close() }()
	switch mode {
	case "api":
		s, err := storage(ctx)
		if err != nil {
			return err
		}
		issuer := os.Getenv("OIDC_ISSUER")
		jwks := os.Getenv("OIDC_JWKS_URL")
		if issuer == "" || jwks == "" {
			return errors.New("OIDC_ISSUER and OIDC_JWKS_URL are required")
		}
		verifier := oidc.NewVerifier(issuer, oidc.NewRemoteKeySet(ctx, jwks), &oidc.Config{
			ClientID: value("OIDC_AUDIENCE", "capsule-api"), SupportedSigningAlgs: []string{"RS256"},
		})
		api := transport.API{
			UseCases:     capsule.Service{Repo: db, Objects: s, Geo: geo},
			Verifier:     transport.OIDCVerifier{Verifier: verifier},
			Readiness:    db,
			SupportEmail: os.Getenv("SUPPORT_EMAIL"),
			WebIssuer:    os.Getenv("DELETION_WEB_ISSUER"),
		}
		server := serve(ctx, ":8080", api.Handler())
		<-ctx.Done()
		return shutdown(ctx, server)
	case "worker":
		jobs, err := asynq.ParseRedisURI(value("REDIS_JOBS_URL", "redis://localhost:6379/1"))
		if err != nil {
			return err
		}
		objects, err := storage(ctx)
		if err != nil {
			return err
		}
		go worker.EraseMedia(ctx, db, objects.RemoveVersions)
		var push *worker.ExpoPush
		if value("EXPO_PUSH_ENABLED", "false") == "true" {
			push = &worker.ExpoPush{
				Endpoint: value("EXPO_PUSH_ENDPOINT", "https://exp.host/--/api/v2/push"),
				Token:    os.Getenv("EXPO_PUSH_ACCESS_TOKEN"),
				Client:   &http.Client{Timeout: 5 * time.Second},
			}
		}
		return (worker.Worker{
			Store:     db,
			Geo:       geo,
			RedisJobs: jobs,
			Brokers:   strings.Split(value("KAFKA_BROKERS", "localhost:9092"), ","),
			Push:      push,
		}).Run(ctx)
	default:
		return fmt.Errorf("unknown mode %q", mode)
	}
}

func serve(ctx context.Context, addr string, h http.Handler) *http.Server {
	server := &http.Server{Addr: addr, Handler: h, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("listener failed", "addr", addr, "error", err)
		}
	}()
	return server
}

func shutdown(ctx context.Context, server *http.Server) error {
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	return server.Shutdown(shutdownCtx)
}

func storage(ctx context.Context) (store.S3, error) {
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(value("AWS_REGION", "us-east-1")))
	if err != nil {
		return store.S3{}, err
	}
	client := func(endpoint string) *s3.Client {
		return s3.NewFromConfig(cfg, func(o *s3.Options) {
			if endpoint != "" {
				o.BaseEndpoint = aws.String(endpoint)
				o.UsePathStyle = true
			}
		})
	}
	return store.S3{Client: client(os.Getenv("S3_ENDPOINT")), Signer: s3.NewPresignClient(client(os.Getenv("S3_PUBLIC_ENDPOINT"))),
		Bucket: value("S3_BUCKET", "capsules")}, nil
}

func value(key, fallback string) string {
	if str := strings.TrimSpace(os.Getenv(key)); str != "" {
		return str
	}
	return fallback
}

func seed(ctx context.Context, db store.Postgres) error {
	lat, err := strconv.ParseFloat(value("DEMO_LAT", "16.0610"), 64)
	if err != nil {
		return err
	}
	lng, err := strconv.ParseFloat(value("DEMO_LNG", "108.2270"), 64)
	if err != nil {
		return err
	}
	issuer := os.Getenv("OIDC_ISSUER")
	alice, err := db.Account(ctx, issuer, "9703c292-3e43-459c-83cb-3224e606e901", "alice")
	if err != nil {
		return err
	}
	bob, err := db.Account(ctx, issuer, "9703c292-3e43-459c-83cb-3224e606e902", "bob")
	if err != nil {
		return err
	}
	s := capsule.Service{Repo: db}
	drafts := []capsule.Draft{
		{ID: "43369eb0-be53-432e-9ce1-cc8a5aba9f01", Title: "Một lời nhắn gần đây", Message: "Bạn đã đến đúng chỗ!", Visibility: "public", DiscoveryMode: "pin", Center: capsule.Point{Latitude: lat, Longitude: lng}, RadiusM: 100, UnlockAt: time.Unix(1700000000, 0)},
		{ID: "43369eb0-be53-432e-9ce1-cc8a5aba9f02", Title: "Hộp của Bob", Message: "Hẹn gặp ở nơi này.", Visibility: "private", RecipientID: bob.ID, DiscoveryMode: "radar", Center: capsule.Point{Latitude: lat + 0.0005, Longitude: lng}, RadiusM: 100, UnlockAt: time.Unix(1700000000, 0)},
	}
	count, err := strconv.Atoi(value("DEMO_COUNT", "2"))
	if err != nil || count < 2 || count > 1000 {
		return errors.New("DEMO_COUNT must be between 2 and 1000")
	}
	for i := 2; i < count; i++ {
		d := drafts[0]
		d.ID = fmt.Sprintf("43369eb0-be53-432e-9ce1-%012d", 10000+i)
		d.Title = fmt.Sprintf("Hộp thử tải %d", i)
		d.Center.Latitude += float64(i%10) * .0002
		d.Center.Longitude += float64(i/10) * .0002
		drafts = append(drafts, d)
	}
	for _, draft := range drafts {
		id, err := s.Create(ctx, alice.ID, draft)
		if err != nil {
			return err
		}
		if err := s.Publish(ctx, alice.ID, id); err != nil {
			return err
		}
	}
	return nil
}
