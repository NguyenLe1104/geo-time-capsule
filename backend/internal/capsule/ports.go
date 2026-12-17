package capsule

import (
	"context"
	"time"
)

type Repository interface {
	Profile(ctx context.Context, user string) (Profile, error)
	SaveProfile(ctx context.Context, user string, profile ProfileInput) error
	Blocks(ctx context.Context, user string) ([]Block, error)
	Unblock(ctx context.Context, user, blockID string) error
	Friends(ctx context.Context, user string) ([]Friend, error)
	RequestFriend(ctx context.Context, user, username string) error
	FriendAction(ctx context.Context, user, target, action string) error
	Notices(ctx context.Context, user string, offset int) (NoticePage, error)
	ReadNotice(ctx context.Context, user, id, kind string) error
	Library(ctx context.Context, user string, filters LibraryFilters) (LibraryPage, error)
	Feedback(ctx context.Context, user, id string) ([]Feedback, error)
	SaveFeedback(ctx context.Context, user, id string, input *Reaction) error
	OperatorUsers(ctx context.Context, username string) ([]OperatorUser, error)
	RestrictUser(ctx context.Context, moderator, target string, restricted bool) error
	RequestDeletion(ctx context.Context, user string, receiptHash []byte) error
	DeletionConfirmed(ctx context.Context, hash [32]byte) (bool, error)
	ReportCapsule(ctx context.Context, user, id, reason string) error
	BlockSender(ctx context.Context, user, id string) error
	Reports(ctx context.Context) ([]Report, error)
	ResolveReport(ctx context.Context, user, id, decision string) error
	Account(ctx context.Context, issuer, subject, username string) (User, error)
	Recipient(ctx context.Context, username string) (User, error)
	SaveDraft(ctx context.Context, owner string, draft Draft) error
	DiscardDraft(ctx context.Context, owner, id string) error
	SendState(ctx context.Context, owner, id string) (SendState, error)
	Sent(ctx context.Context, owner string, page *ListPage) ([]SentItem, error)
	Attachment(ctx context.Context, owner, id, kind string) (Attachment, error)
	DraftAttachments(ctx context.Context, owner, id string) ([]Attachment, bool, error)
	Publish(ctx context.Context, owner, id, recipient string, validated []Attachment) error
	CreateInvitation(ctx context.Context, owner string, draft Draft, codeHash [32]byte, expected string, ttl time.Duration) error
	Invitations(ctx context.Context, owner string, page *ListPage) ([]Invitation, error)
	ClaimInvitation(ctx context.Context, user User, codeHash [32]byte) (InviteReceipt, error)
	RevokeInvitation(ctx context.Context, owner, id string) error
	RenewInvitation(ctx context.Context, owner, id string, codeHash [32]byte, ttl time.Duration) error
	Nearby(ctx context.Context, user string, point Point, candidates []string) ([]Card, error)
	Radar(ctx context.Context, user, id string, point Point) (Radar, error)
	Unlock(ctx context.Context, user, id string, sample Sample, check func(time.Time, time.Time, float64, int, Sample) error) (Unlock, error)
	Content(ctx context.Context, user, id string) (Content, []Attachment, error)
	Opening(ctx context.Context, user, id string) (InboxItem, error)
	Inbox(ctx context.Context, user string, page *ListPage) ([]InboxItem, error)
	CreateJourney(ctx context.Context, user string, req JourneyRequest, hash [32]byte, codeHash []byte) error
	Journeys(ctx context.Context, user string, page *ListPage) ([]JourneySummary, error)
	RevokeJourney(ctx context.Context, user, id string) error
	MeetupRecording(ctx context.Context, user, id string, create bool) (Attachment, error)
	MeetupMemories(ctx context.Context, user string) ([]MeetupMemory, error)
	CreateMeetup(ctx context.Context, user string, request MeetupRequest) error
	Meetups(ctx context.Context, user string) ([]Meetup, error)
	Meetup(ctx context.Context, user, id string) (MeetupDetail, error)
	AcceptMeetup(ctx context.Context, user, id string) error
	SealMeetup(ctx context.Context, user, id string, note MeetupNote) error
	VisitMeetup(ctx context.Context, user, id string, sample Sample) error
	SetNotificationDevice(ctx context.Context, owner string, device NotificationDevice) error
	Passport(ctx context.Context, user string, cursor *Unlock) ([]Entry, error)
}

type ObjectStorage interface {
	Upload(ctx context.Context, attachment Attachment) (Upload, error)
	Validate(ctx context.Context, attachment Attachment) (string, error)
	Read(ctx context.Context, attachment Attachment) (string, error)
}

type GeoIndex interface {
	Candidates(ctx context.Context, point Point) ([]string, error)
}
