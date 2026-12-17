package capsule

import "time"

const (
	VisibilityPublic  = "public"
	VisibilityPrivate = "private"

	DiscoveryPin   = "pin"
	DiscoveryRadar = "radar"

	MediaPhoto = "photo"
	MediaAudio = "audio"

	EventPublished   = "capsule.published"
	EventTimeReached = "capsule.time_reached"
	EventUnlocked    = "capsule.unlocked"
)

type User struct {
	Restricted bool   `json:"-"`
	ID         string `json:"id"`
	Username   string `json:"username"`
}

type Point struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

type GeoEntry struct {
	ID    string
	Point Point
}

type Sample struct {
	Point
	AccuracyM  float64   `json:"accuracy_m"`
	ObservedAt time.Time `json:"observed_at"`
}

type Draft struct {
	ID            string    `json:"id"`
	Title         string    `json:"title"`
	Message       string    `json:"message"`
	Visibility    string    `json:"visibility"`
	RecipientID   string    `json:"recipient_id,omitempty"`
	DiscoveryMode string    `json:"discovery_mode"`
	Center        Point     `json:"center"`
	RadiusM       int       `json:"radius_m"`
	UnlockAt      time.Time `json:"unlock_at"`
}

type Card struct {
	ID            string    `json:"id"`
	Title         string    `json:"title"`
	Visibility    string    `json:"visibility"`
	DiscoveryMode string    `json:"discovery_mode"`
	RadiusM       int       `json:"radius_m"`
	UnlockAt      time.Time `json:"unlock_at"`
	Center        *Point    `json:"center,omitempty"`
	DistanceM     int       `json:"distance_m"`
}

type Radar struct {
	Bearing   int `json:"bearing"`
	DistanceM int `json:"distance_m"`
}

type Unlock struct {
	CapsuleID  string    `json:"capsule_id"`
	UnlockedAt time.Time `json:"unlocked_at"`
}

type Attachment struct {
	ID      string
	Kind    string
	Key     string
	Version string
}

type Upload struct {
	URL    string            `json:"url"`
	Fields map[string]string `json:"fields"`
}

type Content struct {
	Title          string     `json:"title"`
	Message        string     `json:"message"`
	Photo          string     `json:"photo_url,omitempty"`
	Audio          string     `json:"audio_url,omitempty"`
	SenderUsername string     `json:"sender_username,omitempty"`
	UnlockedAt     *time.Time `json:"unlocked_at,omitempty"`
}

type Entry struct {
	Unlock
	Title string `json:"title"`
}

type InboxItem struct {
	CapsuleID string    `json:"capsule_id"`
	Title     string    `json:"title"`
	UnlockAt  time.Time `json:"unlock_at"`
	Status    string    `json:"status"`
}

type Event struct {
	ID         string    `json:"event_id"`
	Kind       string    `json:"type"`
	CapsuleID  string    `json:"capsule_id"`
	UserID     string    `json:"user_id,omitempty"`
	OccurredAt time.Time `json:"occurred_at"`
	Version    int       `json:"version"`
}
