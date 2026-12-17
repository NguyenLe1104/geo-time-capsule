package store

import (
	"context"

	"geotimecapsule/internal/capsule"
)

const communityPageSize = 25

func (p Postgres) Notices(ctx context.Context, user string, offset int) (capsule.NoticePage, error) {
	page := capsule.NoticePage{Items: []capsule.Notice{}}
	rows, err := p.DB.Query(ctx, `WITH history AS (
 SELECT n.*,r.user_id IS NOT NULL AS seen
 FROM capsule_notices($1::uuid) n LEFT JOIN notice_reads r
 ON r.user_id=$1 AND r.capsule_id=n.capsule_id AND r.kind=n.kind
 ), subset AS (
 SELECT * FROM history ORDER BY occurred_at DESC,capsule_id,kind LIMIT $2 OFFSET $3
 )
 SELECT total.unread,s.capsule_id::text,coalesce(s.title,''),coalesce(s.kind,''),coalesce(s.occurred_at,now()),coalesce(s.seen,false)
 FROM (SELECT count(*) unread FROM history WHERE NOT seen) total LEFT JOIN subset s ON true
 ORDER BY s.occurred_at DESC,s.capsule_id,s.kind`, user, communityPageSize+1, offset)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	for rows.Next() {
		var n capsule.Notice
		// An empty page still carries the global unread count.
		var id *string
		if err = rows.Scan(&page.Unread, &id, &n.Title, &n.Kind, &n.OccurredAt, &n.Read); err != nil {
			return page, err
		}
		if id == nil {
			continue
		}
		if len(page.Items) == communityPageSize {
			next := offset + communityPageSize
			page.NextOffset = &next
			break
		}
		n.CapsuleID = *id
		page.Items = append(page.Items, n)
	}
	return page, rows.Err()
}

func (p Postgres) ReadNotice(ctx context.Context, user, id, kind string) error {
	result, err := p.DB.Exec(ctx, `INSERT INTO notice_reads(user_id,capsule_id,kind)
 SELECT $1::uuid,capsule_id,kind FROM capsule_notices($1) WHERE capsule_id=$2::uuid AND kind=$3
 ON CONFLICT(user_id,capsule_id,kind) DO UPDATE SET kind=excluded.kind`, user, id, kind)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrMissing
	}
	return nil
}

func (p Postgres) Library(ctx context.Context, user string, f capsule.LibraryFilters) (capsule.LibraryPage, error) {
	page := capsule.LibraryPage{Items: []capsule.LibraryItem{}}
	rows, err := p.DB.Query(ctx, `WITH items AS (
 SELECT c.id,c.title,c.unlock_at,coalesce(other.username,'') AS username,
 CASE WHEN u.capsule_id IS NOT NULL THEN 'opened' WHEN clock_timestamp()>=c.unlock_at THEN 'due' ELSE 'not_due' END AS status
 FROM capsules c
 LEFT JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=c.recipient_id
 -- Gate the join itself so a username filter cannot identify a locked sender.
 LEFT JOIN users other ON other.id=CASE WHEN $2='sent' THEN c.recipient_id
     WHEN u.capsule_id IS NOT NULL THEN c.owner_id END
 WHERE c.sealed_at IS NOT NULL AND c.removed_at IS NULL
 AND (($2='sent' AND c.owner_id=$1::uuid AND NOT venue_capsule(c.id)) OR
      ($2='inbox' AND c.recipient_id=$1::uuid AND c.visibility='private' AND can_contact(c.owner_id,$1)))
 AND ($3='' OR strpos(lower(c.title),lower($3))>0) AND ($4='' OR other.username=$4)
 )
 SELECT id::text,title,unlock_at,status,username FROM items WHERE $5='' OR status=$5
 ORDER BY CASE WHEN $6='oldest' THEN unlock_at END ASC,unlock_at DESC,id
 LIMIT $7 OFFSET $8`, user, f.Folder, f.Query, f.Username, f.Status, f.Order, communityPageSize+1, f.Offset)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	for rows.Next() {
		var i capsule.LibraryItem
		if err = rows.Scan(&i.CapsuleID, &i.Title, &i.UnlockAt, &i.Status, &i.Username); err != nil {
			return page, err
		}
		if len(page.Items) == communityPageSize {
			next := f.Offset + communityPageSize
			page.NextOffset = &next
			break
		}
		page.Items = append(page.Items, i)
	}
	return page, rows.Err()
}

// Feedback returns all replies to the sender. Every other reader needs an
// unlock, and only ever sees their own reply, including on a public box.
func (p Postgres) Feedback(ctx context.Context, user, id string) ([]capsule.Feedback, error) {
	rows, err := p.DB.Query(ctx, `SELECT f.user_id IS NOT NULL,coalesce(u.username,''),coalesce(f.reaction,''),coalesce(f.message,''),coalesce(f.updated_at,now())
 FROM capsules c
 LEFT JOIN capsule_feedback f ON f.capsule_id=c.id AND (c.owner_id=$1 OR f.user_id=$1)
 AND can_contact(f.user_id,c.owner_id) AND can_contact(c.owner_id,f.user_id)
 LEFT JOIN users u ON u.id=f.user_id
 WHERE c.id=$2::uuid AND c.sealed_at IS NOT NULL AND c.removed_at IS NULL AND NOT venue_capsule(c.id)
 AND (c.owner_id=$1::uuid OR (can_contact(c.owner_id,$1) AND can_contact($1,c.owner_id)
 AND (c.recipient_id=$1 OR c.visibility='public')
 AND EXISTS(SELECT FROM unlocks WHERE capsule_id=c.id AND user_id=$1)))
 ORDER BY f.updated_at DESC,f.user_id`, user, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []capsule.Feedback
	for rows.Next() {
		if result == nil {
			result = []capsule.Feedback{}
		}
		var f capsule.Feedback
		var submitted bool
		if err = rows.Scan(&submitted, &f.Username, &f.Reaction.Reaction, &f.Message, &f.UpdatedAt); err != nil {
			return nil, err
		}
		if submitted {
			result = append(result, f)
		}
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	if result == nil {
		return nil, capsule.ErrMissing
	}
	return result, nil
}

func (p Postgres) SaveFeedback(ctx context.Context, user, id string, input *capsule.Reaction) error {
	if input == nil {
		// Removing a personal reply remains possible after the sender blocks the reader.
		var allowed bool
		err := p.DB.QueryRow(ctx, `WITH removed AS (
  DELETE FROM capsule_feedback WHERE capsule_id=$1::uuid AND user_id=$2::uuid RETURNING 1
 ) SELECT EXISTS(SELECT FROM removed) OR EXISTS(
  SELECT FROM visible_capsules($2) c JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=$2
  WHERE c.id=$1 AND c.owner_id<>$2 AND NOT venue_capsule(c.id) AND can_contact($2,c.owner_id)
 )`, id, user).Scan(&allowed)
		if err != nil {
			return err
		}
		if !allowed {
			return capsule.ErrMissing
		}
		return nil
	}
	result, err := p.DB.Exec(ctx, `INSERT INTO capsule_feedback(capsule_id,user_id,reaction,message)
 SELECT c.id,$1::uuid,$3,$4 FROM visible_capsules($1) c JOIN unlocks u ON u.capsule_id=c.id AND u.user_id=$1
 WHERE c.id=$2::uuid AND c.owner_id<>$1 AND can_contact($1,c.owner_id) AND NOT venue_capsule(c.id)
 ON CONFLICT(capsule_id,user_id) DO UPDATE SET reaction=excluded.reaction,message=excluded.message,
 updated_at=CASE WHEN (capsule_feedback.reaction,capsule_feedback.message) IS DISTINCT FROM
 (excluded.reaction,excluded.message) THEN clock_timestamp() ELSE capsule_feedback.updated_at END`, user, id, input.Reaction, input.Message)
	if err != nil {
		return translate(err)
	}
	if result.RowsAffected() == 0 {
		return capsule.ErrMissing
	}
	return nil
}
