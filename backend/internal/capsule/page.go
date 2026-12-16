package capsule

import "time"

// ListPage is optional for older clients. At and ID are the last row returned,
// in the list's existing timestamp order with ascending UUID as a tie breaker.
type ListPage struct {
	Limit int
	At    time.Time
	ID    string
}
