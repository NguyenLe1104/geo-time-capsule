package store

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"geotimecapsule/internal/capsule"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/aws/smithy-go"
)

type S3 struct {
	Client *s3.Client
	Signer *s3.PresignClient
	Bucket string
}

func (s S3) Initialize(ctx context.Context) error {
	if _, err := s.Client.HeadBucket(ctx, &s3.HeadBucketInput{Bucket: &s.Bucket}); err != nil {
		if _, err := s.Client.CreateBucket(ctx, &s3.CreateBucketInput{Bucket: &s.Bucket}); err != nil {
			return err
		}
	}
	_, err := s.Client.PutBucketVersioning(ctx, &s3.PutBucketVersioningInput{Bucket: &s.Bucket, VersioningConfiguration: &types.VersioningConfiguration{Status: types.BucketVersioningStatusEnabled}})
	return err
}

// RemoveVersions deletes every version, including versions superseded before publish.
func (s S3) RemoveVersions(ctx context.Context, key string) error {
	if !strings.HasPrefix(key, "capsules/") {
		return errors.New("invalid media key")
	}
	pages := s3.NewListObjectVersionsPaginator(s.Client, &s3.ListObjectVersionsInput{Bucket: &s.Bucket, Prefix: &key})
	remove := func(k, v *string) error {
		if aws.ToString(k) != key {
			return nil
		}
		if aws.ToString(v) == "" {
			return errors.New("missing media version")
		}
		_, err := s.Client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: &s.Bucket, Key: k, VersionId: v})
		return err
	}
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, obj := range page.Versions {
			if err := remove(obj.Key, obj.VersionId); err != nil {
				return err
			}
		}
		for _, obj := range page.DeleteMarkers {
			if err := remove(obj.Key, obj.VersionId); err != nil {
				return err
			}
		}
	}
	return nil
}

func mediaSpec(kind string) (string, int64) {
	if kind == "photo" {
		return "image/jpeg", 8 * 1024 * 1024
	}
	return "audio/mp4", 3 * 1024 * 1024
}

func (s S3) Upload(ctx context.Context, a capsule.Attachment) (capsule.Upload, error) {
	mime, max := mediaSpec(a.Kind)
	request, err := s.Signer.PresignPostObject(ctx, &s3.PutObjectInput{Bucket: &s.Bucket, Key: &a.Key, ContentType: &mime}, func(o *s3.PresignPostOptions) {
		o.Expires = 5 * time.Minute
		o.Conditions = []interface{}{[]interface{}{"content-length-range", 1, max}, map[string]string{"Content-Type": mime}}
	})
	if err != nil {
		return capsule.Upload{}, err
	}
	request.Values["Content-Type"] = mime
	return capsule.Upload{URL: request.URL, Fields: request.Values}, nil
}

func (s S3) Validate(ctx context.Context, a capsule.Attachment) (string, error) {
	object, err := s.Client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: &s.Bucket, Key: &a.Key})
	if err != nil {
		var api smithy.APIError
		if errors.As(err, &api) && (api.ErrorCode() == "NotFound" || api.ErrorCode() == "NoSuchKey") {
			return "", capsule.ErrMedia
		}
		return "", err
	}
	mime, limit := mediaSpec(a.Kind)
	version := aws.ToString(object.VersionId)
	if version == "" || version == "null" || aws.ToInt64(object.ContentLength) < 1 || aws.ToInt64(object.ContentLength) > limit || aws.ToString(object.ContentType) != mime {
		return "", capsule.ErrMedia
	}
	part, err := s.Client.GetObject(ctx, &s3.GetObjectInput{Bucket: &s.Bucket, Key: &a.Key, VersionId: &version, Range: aws.String("bytes=0-511")})
	if err != nil {
		return "", err
	}
	defer func() { _ = part.Body.Close() }()
	prefix, err := io.ReadAll(io.LimitReader(part.Body, 512))
	if err != nil {
		return "", err
	}
	switch a.Kind {
	case "photo":
		if http.DetectContentType(prefix) != "image/jpeg" {
			return "", capsule.ErrMedia
		}
	case "audio":
		if len(prefix) < 12 || !bytes.Equal(prefix[4:8], []byte("ftyp")) {
			return "", capsule.ErrMedia
		}
	}
	return version, nil
}

func (s S3) Read(ctx context.Context, a capsule.Attachment) (string, error) {
	mime, _ := mediaSpec(a.Kind)
	if strings.TrimSpace(a.Version) == "" {
		return "", capsule.ErrMedia
	}
	request, err := s.Signer.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: &s.Bucket, Key: &a.Key, VersionId: &a.Version,
		ResponseContentType: &mime, ResponseCacheControl: aws.String("private, no-store"),
	}, s3.WithPresignExpires(time.Minute))
	if err != nil {
		return "", err
	}
	return request.URL, nil
}
