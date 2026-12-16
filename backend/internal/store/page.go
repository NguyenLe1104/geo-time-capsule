package store

import "geotimecapsule/internal/capsule"

// A NULL PostgreSQL limit preserves the legacy array. Fetch one extra row
// for next_cursor without a second query or a count over the whole history.
func listArgs(user string, page *capsule.ListPage) []any {
	args := []any{user, nil, nil, nil}
	if page != nil {
		args[3] = page.Limit + 1
		if page.ID != "" {
			args[1], args[2] = page.At, page.ID
		}
	}
	return args
}
