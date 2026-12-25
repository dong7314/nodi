package api

import (
	"maps"
	"strings"
	"testing"
)

func TestIntegrationCommentDepthAndSubtreeDeletion(t *testing.T) {
	s := integrationServer(t)
	_, owner := integrationUser(t, s)
	member, viewer := integrationUser(t, s)
	requireStatus(t, integrationRequest(s, "POST", "/pages", owner, map[string]any{"id": "note"}), 201)
	requireStatus(t, integrationRequest(s, "PUT", "/pages/note/shares/"+member.ID.String(), owner, map[string]any{"permission": "view"}), 200)

	newThread := func(id string) string {
		t.Helper()
		res := integrationRequest(s, "POST", "/pages/note/comments", owner, map[string]any{"id": id, "blockId": "a", "body": "Original"})
		requireStatus(t, res, 201)
		return responseData[commentThread](t, res).Messages[0].ID
	}
	root, other := newThread("thread"), newThread("other")
	const messages = "/comments/thread/messages"
	reply := func(token, id, parent string) {
		t.Helper()
		res := integrationRequest(s, "POST", messages, token, map[string]any{"id": id, "parentId": parent, "body": id})
		requireStatus(t, res, 201)
		for _, m := range responseData[commentThread](t, res).Messages {
			if m.ID == id && m.ParentID != nil && *m.ParentID == parent {
				return
			}
		}
		t.Fatalf("expected %s to reply directly to %s", id, parent)
	}
	reply(viewer, "reply", root)
	reply(owner, "nested", "reply")
	for _, test := range []struct{ parent, code string }{
		{"nested", "COMMENT_DEPTH_LIMIT"},
		{other, "INVALID_COMMENT_PARENT"},
		{"missing", "INVALID_COMMENT_PARENT"},
	} {
		res := integrationRequest(s, "POST", messages, owner, map[string]any{"parentId": test.parent, "body": "invalid"})
		requireStatus(t, res, 400)
		if !strings.Contains(res.Body.String(), test.code) {
			t.Fatalf("parent %q: expected %s, got %s", test.parent, test.code, res.Body.String())
		}
	}

	notifications := func() []notification {
		t.Helper()
		res := integrationRequest(s, "GET", "/notifications", viewer, nil)
		requireStatus(t, res, 200)
		var result []notification
		for _, n := range responseData[[]notification](t, res) {
			if n.ThreadID != nil && *n.ThreadID == "thread" {
				result = append(result, n)
			}
		}
		return result
	}
	if got := notifications(); len(got) != 2 || got[0].Description != "nested" {
		t.Fatalf("expected original and nested comment notifications, got %+v", got)
	}
	checkThread := func(want map[string]string) {
		t.Helper()
		for _, path := range []string{"/pages/note/comments", "/comments"} {
			res := integrationRequest(s, "GET", path, viewer, nil)
			requireStatus(t, res, 200)
			var got map[string]string
			for _, thread := range responseData[[]commentThread](t, res) {
				if thread.ID != "thread" {
					continue
				}
				got = make(map[string]string)
				for _, m := range thread.Messages {
					if m.ParentID == nil {
						got[m.ID] = ""
					} else {
						got[m.ID] = *m.ParentID
					}
				}
			}
			if (got == nil) != (want == nil) || !maps.Equal(got, want) {
				t.Fatalf("%s: expected parents %v, got %v", path, want, got)
			}
		}
	}
	reply(owner, "sibling", root)
	checkThread(map[string]string{root: "", "reply": root, "nested": "reply", "sibling": root})
	requireStatus(t, integrationRequest(s, "DELETE", messages+"/nested", viewer, nil), 403)
	requireStatus(t, integrationRequest(s, "DELETE", messages+"/reply", viewer, nil), 204)
	checkThread(map[string]string{root: "", "sibling": root})
	reply(viewer, "child", "sibling")
	requireStatus(t, integrationRequest(s, "DELETE", messages+"/"+root, owner, nil), 204)
	checkThread(nil)
	if got := notifications(); len(got) != 0 {
		t.Fatalf("deleted thread still has notifications: %+v", got)
	}
}
