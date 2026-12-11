package store

import (
	"context"
	"math"
	"strconv"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/redis/go-redis/v9"
)

const geoIndex = "capsules:public:geo"
const geoReady = "capsules:public:ready"

type RedisGeo struct{ Redis *redis.Client }

func (r RedisGeo) Candidates(ctx context.Context, p capsule.Point) ([]string, error) {
	if math.Abs(p.Latitude) >= 85.02 {
		return nil, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 200*time.Millisecond)
	defer cancel()
	ready, err := r.Redis.Exists(ctx, geoReady).Result()
	if err != nil || ready == 0 {
		return nil, err
	}
	result, err := r.Redis.GeoSearch(ctx, geoIndex, &redis.GeoSearchQuery{
		Longitude: p.Longitude, Latitude: p.Latitude, Radius: 2050, RadiusUnit: "m", Sort: "ASC", Count: 200,
	}).Result()
	if err != nil || len(result) == 0 || len(result) == 200 {
		return nil, err
	}
	return result, nil
}

func locations(entries []capsule.GeoEntry) []*redis.GeoLocation {
	list := make([]*redis.GeoLocation, 0, len(entries))
	for _, e := range entries {
		if math.Abs(e.Point.Latitude) <= 85.05112878 {
			list = append(list, &redis.GeoLocation{Name: e.ID, Latitude: e.Point.Latitude, Longitude: e.Point.Longitude})
		}
	}
	return list
}

func (r RedisGeo) Add(ctx context.Context, entries []capsule.GeoEntry) error {
	if list := locations(entries); len(list) > 0 {
		return r.Redis.GeoAdd(ctx, geoIndex, list...).Err()
	}
	return nil
}

func (r RedisGeo) Rebuild(ctx context.Context, entries []capsule.GeoEntry) error {
	list := locations(entries)
	_, err := r.Redis.TxPipelined(ctx, func(pipe redis.Pipeliner) error {
		pipe.Del(ctx, geoIndex)
		for start := 0; start < len(list); start += 500 {
			pipe.GeoAdd(ctx, geoIndex, list[start:min(start+500, len(list))]...)
		}
		pipe.Set(ctx, geoReady, strconv.Itoa(len(list)), 70*time.Second)
		return nil
	})
	return err
}
