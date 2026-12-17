package worker

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/hibiken/asynq"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/twmb/franz-go/pkg/kgo"
)

const (
	Topic    = "capsule.events.v1"
	TaskType = "capsule:reach-time"
)

var (
	dueLag = prometheus.NewHistogram(prometheus.HistogramOpts{
		Name:    "capsule_schedule_delay_seconds",
		Help:    "Delay from scheduled time to database notification",
		Buckets: []float64{.5, 1, 5, 10, 15, 30, 60, 120, 600},
	})
	outboxAge = prometheus.NewGauge(prometheus.GaugeOpts{
		Name: "capsule_outbox_oldest_seconds",
		Help: "Age of the oldest unpublished event",
	})
	consumerLag = prometheus.NewGaugeVec(prometheus.GaugeOpts{
		Name: "capsule_kafka_consumer_lag",
		Help: "Records behind the partition high watermark",
	}, []string{"group", "partition"})
)

func init() {
	prometheus.MustRegister(dueLag, outboxAge, consumerLag)
}

type Store interface {
	Relay(ctx context.Context, publish func(capsule.Event) error) (bool, error)
	Oldest(ctx context.Context) (float64, error)
	Timetable(ctx context.Context, id string) (time.Time, error)
	MarkDue(ctx context.Context, id string) ([]float64, error)
	ProjectPassport(ctx context.Context, event capsule.Event) error
	GeoEntries(ctx context.Context, id string) ([]capsule.GeoEntry, error)
	QueueNotifications(ctx context.Context, event capsule.Event) error
	DeliverNotification(ctx context.Context, deliver func(capsule.NotificationDelivery) (capsule.NotificationResult, error)) (bool, error)
	CleanNotificationDeliveries(ctx context.Context) error
}

type GeoCache interface {
	Add(ctx context.Context, entries []capsule.GeoEntry) error
	Rebuild(ctx context.Context, entries []capsule.GeoEntry) error
}

type Scheduler interface {
	ScheduleDue(ctx context.Context, capsuleID string, at time.Time) error
}

type asynqScheduler struct {
	client *asynq.Client
}

func (s asynqScheduler) ScheduleDue(ctx context.Context, capsuleID string, at time.Time) error {
	_, err := s.client.EnqueueContext(
		ctx,
		asynq.NewTask(TaskType, []byte(capsuleID)),
		asynq.TaskID("time-"+capsuleID),
		asynq.ProcessAt(at),
		asynq.MaxRetry(8),
		asynq.Timeout(15*time.Second),
	)
	if errors.Is(err, asynq.ErrTaskIDConflict) {
		return nil
	}
	return err
}

type Worker struct {
	Store     Store
	Geo       GeoCache
	RedisJobs asynq.RedisConnOpt
	Brokers   []string
	Push      *ExpoPush
}

func (w Worker) Run(ctx context.Context) error {
	producer, err := kgo.NewClient(kgo.SeedBrokers(w.Brokers...), kgo.RecordDeliveryTimeout(5*time.Second))
	if err != nil {
		return fmt.Errorf("create kafka producer: %w", err)
	}
	defer producer.Close()

	tasks := asynq.NewClient(w.RedisJobs)
	defer func() { _ = tasks.Close() }()
	scheduler := asynqScheduler{client: tasks}

	server := asynq.NewServer(w.RedisJobs, asynq.Config{Concurrency: 4, ShutdownTimeout: 5 * time.Second})
	router := asynq.NewServeMux()
	router.HandleFunc(TaskType, func(ctx context.Context, task *asynq.Task) error {
		id := string(task.Payload())
		if !capsule.ValidID(id) {
			return asynq.SkipRetry
		}
		return w.markDue(ctx, id)
	})

	var group sync.WaitGroup
	run := func(f func()) { group.Go(f) }

	run(func() {
		ticker(ctx, 2*time.Second, func(ctx context.Context) error {
			if err := server.Start(router); errors.Is(err, asynq.ErrServerClosed) {
				return nil
			} else if err != nil {
				return err
			}
			<-ctx.Done()
			server.Shutdown()
			return nil
		})
	})

	run(func() {
		ticker(ctx, time.Second, func(ctx context.Context) error {
			return w.relayPending(ctx, func(eventCtx context.Context, e capsule.Event) error {
				body, err := json.Marshal(e)
				if err != nil {
					return err
				}
				return producer.ProduceSync(eventCtx, &kgo.Record{
					Topic: Topic,
					Key:   []byte(e.CapsuleID),
					Value: body,
				}).FirstErr()
			})
		})
	})

	run(func() {
		ticker(ctx, 30*time.Second, func(ctx context.Context) error {
			return w.markDue(ctx, "")
		})
	})

	run(func() {
		ticker(ctx, 30*time.Second, func(ctx context.Context) error {
			rows, err := w.Store.GeoEntries(ctx, "")
			if err != nil {
				return err
			}
			return w.Geo.Rebuild(ctx, rows)
		})
	})

	run(func() {
		ticker(ctx, 5*time.Second, func(ctx context.Context) error {
			value, err := w.Store.Oldest(ctx)
			if err == nil {
				outboxAge.Set(value)
			}
			return err
		})
	})

	run(func() { w.consume(ctx, "capsule-geo", w.handleGeoEvent) })
	run(func() {
		w.consume(ctx, "capsule-timer", func(ctx context.Context, e capsule.Event) error {
			return w.handleTimerEvent(ctx, scheduler, e)
		})
	})
	run(func() { w.consume(ctx, "capsule-passport", w.handlePassportEvent) })
	run(func() { w.consume(ctx, "capsule-notifications", w.Store.QueueNotifications) })
	run(func() { ticker(ctx, time.Hour, w.Store.CleanNotificationDeliveries) })
	if w.Push != nil {
		run(func() {
			ticker(ctx, 2*time.Second, func(ctx context.Context) error {
				for range 20 {
					attempt, cancel := context.WithTimeout(ctx, 7*time.Second)
					found, err := w.Store.DeliverNotification(attempt, func(delivery capsule.NotificationDelivery) (capsule.NotificationResult, error) {
						result, err := w.Push.Deliver(attempt, delivery)
						if err != nil {
							slog.Warn("notification delivery will retry", "type", fmt.Sprintf("%T", err))
						}
						return result, err
					})
					cancel()
					if err != nil || !found {
						return err
					}
				}
				return nil
			})
		})
	}

	group.Wait()
	return nil
}

// Drain a burst in order, one transaction at a time. The ticker backs off
// only when there is no work left or a publication fails.
func (w Worker) relayPending(ctx context.Context, publish func(context.Context, capsule.Event) error) error {
	for ctx.Err() == nil {
		eventCtx, cancel := context.WithTimeout(ctx, 7*time.Second)
		sent, err := w.Store.Relay(eventCtx, func(e capsule.Event) error {
			return publish(eventCtx, e)
		})
		cancel()
		if err != nil || !sent {
			return err
		}
	}
	return nil
}

func (w Worker) markDue(ctx context.Context, id string) error {
	ages, err := w.Store.MarkDue(ctx, id)
	for _, age := range ages {
		dueLag.Observe(age)
	}
	return err
}

func (w Worker) handleGeoEvent(ctx context.Context, e capsule.Event) error {
	if e.Kind != capsule.EventPublished {
		return nil
	}
	rows, err := w.Store.GeoEntries(ctx, e.CapsuleID)
	if err != nil {
		return err
	}
	return w.Geo.Add(ctx, rows)
}

func (w Worker) handleTimerEvent(ctx context.Context, scheduler Scheduler, e capsule.Event) error {
	if e.Kind != capsule.EventPublished {
		return nil
	}
	at, err := w.Store.Timetable(ctx, e.CapsuleID)
	// Account deletion can remove the capsule after Kafka received its publication.
	if errors.Is(err, capsule.ErrMissing) {
		return nil
	}
	if err != nil {
		return err
	}
	return scheduler.ScheduleDue(ctx, e.CapsuleID, roundUpSecond(at))
}

func (w Worker) handlePassportEvent(ctx context.Context, e capsule.Event) error {
	if e.Kind != capsule.EventUnlocked {
		return nil
	}
	return w.Store.ProjectPassport(ctx, e)
}

// roundUpSecond aligns timestamps to Asynq's 1-second scheduling precision without firing early.
func roundUpSecond(at time.Time) time.Time {
	if second := at.Truncate(time.Second); second.Before(at) {
		return second.Add(time.Second)
	}
	return at
}

func ticker(ctx context.Context, delay time.Duration, action func(context.Context) error) {
	for ctx.Err() == nil {
		if err := action(ctx); err != nil && ctx.Err() == nil {
			slog.Warn("background action will retry", "type", fmt.Sprintf("%T", err))
		}
		if !pause(ctx, delay) {
			return
		}
	}
}

func pause(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
