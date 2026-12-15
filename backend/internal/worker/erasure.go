package worker

import (
	"context"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"time"
)

var eraseFailures = promauto.NewCounter(prometheus.CounterOpts{Name: "capsule_media_erasure_failures_total", Help: "Failed media cleanup attempts"})

type ErasureQueue interface {
	EraseOne(context.Context, func(context.Context, string) error) (bool, error)
}

func EraseMedia(ctx context.Context, queue ErasureQueue, remove func(context.Context, string) error) {
	for ctx.Err() == nil {
		attempt, cancel := context.WithTimeout(ctx, 45*time.Second)
		found, err := queue.EraseOne(attempt, remove)
		cancel()
		if err != nil {
			eraseFailures.Inc()
		} else if found {
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
}
