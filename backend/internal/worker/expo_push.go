package worker

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"geotimecapsule/internal/capsule"
)

type ExpoPush struct {
	Endpoint string
	Token    string
	Client   *http.Client
}

type pushStatus struct {
	Status  string `json:"status"`
	ID      string `json:"id"`
	Details struct {
		Error string `json:"error"`
	} `json:"details"`
}

func (p ExpoPush) Deliver(ctx context.Context, delivery capsule.NotificationDelivery) (capsule.NotificationResult, error) {
	if delivery.Ticket != "" {
		var response struct {
			Data map[string]pushStatus `json:"data"`
		}
		if err := p.post(ctx, "/getReceipts", map[string][]string{"ids": {delivery.Ticket}}, &response); err != nil {
			return capsule.NotificationResult{}, err
		}
		status, ok := response.Data[delivery.Ticket]
		if !ok {
			return capsule.NotificationResult{}, nil
		}
		return status.result(true)
	}
	title, message, channel := "Hộp mới", "Bạn vừa nhận một hộp thời gian.", "new-capsules"
	if delivery.Kind == capsule.EventTimeReached {
		title, message, channel = "Hộp đến giờ mở", "Một hộp thời gian đã đến giờ mở.", "due-capsules"
	}
	payload := struct {
		To        string            `json:"to"`
		Title     string            `json:"title"`
		Body      string            `json:"body"`
		ChannelID string            `json:"channelId"`
		Collapse  string            `json:"collapseId"`
		Tag       string            `json:"tag"`
		Priority  string            `json:"priority"`
		TTL       int               `json:"ttl"`
		Data      map[string]string `json:"data"`
	}{
		To: delivery.Token, Title: title, Body: message, ChannelID: channel, TTL: 21600,
		Collapse: channel + ":" + delivery.CapsuleID, Tag: channel + ":" + delivery.CapsuleID, Priority: "high",
		Data: map[string]string{"kind": "capsule-notification", "capsule_id": delivery.CapsuleID, "recipient_id": delivery.RecipientID},
	}
	var response struct {
		Data []pushStatus `json:"data"`
	}
	if err := p.post(ctx, "/send", [1]any{payload}, &response); err != nil {
		return capsule.NotificationResult{}, err
	}
	if len(response.Data) != 1 {
		return capsule.NotificationResult{}, errors.New("push service did not acknowledge the delivery")
	}
	return response.Data[0].result(false)
}

func (s pushStatus) result(receipt bool) (capsule.NotificationResult, error) {
	switch {
	case s.Status == "ok" && receipt:
		return capsule.NotificationResult{Done: true}, nil
	case s.Status == "ok" && s.ID != "":
		return capsule.NotificationResult{Ticket: s.ID}, nil
	case s.Details.Error == "DeviceNotRegistered":
		return capsule.NotificationResult{Done: true, InvalidDevice: true}, nil
	case s.Details.Error == "MessageTooBig":
		return capsule.NotificationResult{Done: true}, nil
	default:
		return capsule.NotificationResult{}, errors.New("push delivery rejected")
	}
}

func (p ExpoPush) post(ctx context.Context, path string, value, result any) error {
	body, err := json.Marshal(value)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(p.Endpoint, "/")+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if p.Token != "" {
		req.Header.Set("Authorization", "Bearer "+p.Token)
	}
	response, err := p.Client.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = response.Body.Close() }()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("push service returned %d", response.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(response.Body, 16<<10)).Decode(result)
}
