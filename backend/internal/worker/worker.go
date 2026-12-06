package worker

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"geotimecapsule/internal/capsule"
	"geotimecapsule/internal/store"
	"github.com/hibiken/asynq"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/twmb/franz-go/pkg/kgo"
)

const Topic = "capsule.events.v1"
const TaskType = "capsule:reach-time"

var dueLag = prometheus.NewHistogram(prometheus.HistogramOpts{Name: "capsule_schedule_delay_seconds", Help: "Delay from scheduled time to database notification", Buckets: []float64{.5, 1, 5, 10, 15, 30, 60, 120, 600}})
var outboxAge = prometheus.NewGauge(prometheus.GaugeOpts{Name: "capsule_outbox_oldest_seconds", Help: "Age of the oldest unpublished event"})
var consumerLag = prometheus.NewGaugeVec(prometheus.GaugeOpts{Name: "capsule_kafka_consumer_lag", Help: "Records behind the partition high watermark"}, []string{"group", "partition"})

func init() { prometheus.MustRegister(dueLag, outboxAge, consumerLag) }

type Worker struct {
	DB        store.Postgres
	Geo       store.RedisGeo
	RedisJobs asynq.RedisConnOpt
	Brokers   []string
}

func (w Worker) Run(ctx context.Context) error {
	producer, err := kgo.NewClient(kgo.SeedBrokers(w.Brokers...), kgo.RecordDeliveryTimeout(5*time.Second))
	if err != nil {
		return err
	}
	defer producer.Close()
	tasks := asynq.NewClient(w.RedisJobs)
	defer func() { _ = tasks.Close() }()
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
			for range 50 {
				eventCtx, cancel := context.WithTimeout(ctx, 7*time.Second)
				sent, err := w.DB.Relay(eventCtx, func(e capsule.Event) error {
					body, err := json.Marshal(e)
					if err != nil {
						return err
					}
					return producer.ProduceSync(eventCtx, &kgo.Record{Topic: Topic, Key: []byte(e.CapsuleID), Value: body}).FirstErr()
				})
				cancel()
				if err != nil || !sent {
					return err
				}
			}
			return nil
		})
	})
	run(func() { ticker(ctx, 30*time.Second, func(ctx context.Context) error { return w.markDue(ctx, "") }) })
	run(func() {
		ticker(ctx, 30*time.Second, func(ctx context.Context) error {
			rows, err := w.DB.GeoEntries(ctx, "")
			if err != nil {
				return err
			}
			return w.Geo.Rebuild(ctx, rows)
		})
	})
	run(func() {
		ticker(ctx, 5*time.Second, func(ctx context.Context) error {
			value, err := w.DB.Oldest(ctx)
			if err == nil {
				outboxAge.Set(value)
			}
			return err
		})
	})
	run(func() {
		w.consume(ctx, "capsule-geo", func(ctx context.Context, e capsule.Event) error {
			if e.Kind != "capsule.published" {
				return nil
			}
			rows, err := w.DB.GeoEntries(ctx, e.CapsuleID)
			if err != nil {
				return err
			}
			return w.Geo.Add(ctx, rows)
		})
	})
	run(func() {
		w.consume(ctx, "capsule-timer", func(ctx context.Context, e capsule.Event) error {
			if e.Kind != "capsule.published" {
				return nil
			}
			at, err := w.DB.Timetable(ctx, e.CapsuleID)
			if err != nil {
				return err
			}
			// Asynq persists schedule times with second precision.
			if second := at.Truncate(time.Second); second.Before(at) {
				at = second.Add(time.Second)
			}
			_, err = tasks.EnqueueContext(ctx, asynq.NewTask(TaskType, []byte(e.CapsuleID)), asynq.TaskID("time-"+e.CapsuleID),
				asynq.ProcessAt(at), asynq.MaxRetry(8), asynq.Timeout(15*time.Second))
			if errors.Is(err, asynq.ErrTaskIDConflict) {
				return nil
			}
			return err
		})
	})
	run(func() {
		w.consume(ctx, "capsule-passport", func(ctx context.Context, e capsule.Event) error {
			if e.Kind != "capsule.unlocked" {
				return nil
			}
			return w.DB.ProjectPassport(ctx, e)
		})
	})
	group.Wait()
	return nil
}

func (w Worker) markDue(ctx context.Context, id string) error {
	ages, err := w.DB.MarkDue(ctx, id)
	for _, age := range ages {
		dueLag.Observe(age)
	}
	return err
}

func (w Worker) consume(ctx context.Context, group string, handle func(context.Context, capsule.Event) error) {
	client, err := kgo.NewClient(kgo.SeedBrokers(w.Brokers...), kgo.ConsumeTopics(Topic), kgo.ConsumerGroup(group),
		kgo.DisableAutoCommit(), kgo.BlockRebalanceOnPoll())
	if err != nil {
		slog.Error("consumer configuration", "group", group, "error", err)
		return
	}
	defer client.CloseAllowingRebalance()
	for ctx.Err() == nil {
		fetch := client.PollRecords(ctx, 1)
		fetch.EachPartition(func(p kgo.FetchTopicPartition) {
			for _, r := range p.Records {
				consumerLag.WithLabelValues(group, fmt.Sprint(p.Partition)).Set(float64(max(0, p.HighWatermark-r.Offset-1)))
				var e capsule.Event
				valid := json.Unmarshal(r.Value, &e) == nil && e.Version == 1 && capsule.ValidID(e.ID) && capsule.ValidID(e.CapsuleID) &&
					(e.Kind == "capsule.published" || e.Kind == "capsule.time_reached" || (e.Kind == "capsule.unlocked" && capsule.ValidID(e.UserID)))
				if !valid {
					slog.Error("invalid capsule event", "group", group, "offset", r.Offset)
				}
				for ctx.Err() == nil {
					attempt, cancel := context.WithTimeout(ctx, 8*time.Second)
					var err error
					if valid {
						err = handle(attempt, e)
					}
					if err == nil {
						err = client.CommitRecords(attempt, r)
					}
					cancel()
					if err == nil {
						break
					}
					slog.Warn("consumer will retry", "group", group, "type", strings.TrimPrefix(fmt.Sprintf("%T", err), "*"))
					if !pause(ctx, time.Second) {
						break
					}
				}
			}
		})
		client.AllowRebalance()
		if len(fetch.Errors()) > 0 && !pause(ctx, time.Second) {
			return
		}
	}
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
