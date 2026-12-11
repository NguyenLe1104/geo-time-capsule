package worker

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/twmb/franz-go/pkg/kgo"
)

func (w Worker) consume(ctx context.Context, group string, handle func(context.Context, capsule.Event) error) {
	client, err := kgo.NewClient(
		kgo.SeedBrokers(w.Brokers...),
		kgo.ConsumeTopics(Topic),
		kgo.ConsumerGroup(group),
		kgo.DisableAutoCommit(),
		kgo.BlockRebalanceOnPoll(),
	)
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
				valid := json.Unmarshal(r.Value, &e) == nil && e.Valid()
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
