package main

import "testing"

func TestSinceAndSummary(t *testing.T) {
	s := &Server{st: State{}}
	n := func(i int) *int { return &i }
	t1 := s.tick()
	s.st.Actions = append(s.st.Actions,
		Action{Episode: "a.mp3", Action: "play", Position: n(100), Total: n(1000), Timestamp: "2026-12-19T10:00:00", Uploaded: t1},
		Action{Episode: "b.mp3", Action: "play", Position: n(980), Total: n(1000), Timestamp: "2026-12-19T10:00:00", Uploaded: t1})
	t2 := s.tick()
	s.st.Actions = append(s.st.Actions,
		Action{Episode: "a.mp3", Action: "play", Position: n(990), Total: n(1000), Timestamp: "2026-12-19T11:00:00", Uploaded: t2},
		Action{Episode: "b.mp3", Action: "delete", Timestamp: "2026-12-19T12:00:00", Uploaded: t2})

	if got, ts := s.actionsSince(t1, "", ""); len(got) != 2 || ts != t2 {
		t.Fatalf("since t1: %d actions, ts %d (want 2, %d)", len(got), ts, t2)
	}
	if got, _ := s.actionsSince(t2, "", ""); len(got) != 0 {
		t.Fatalf("since latest: %d actions, want 0", len(got))
	}
	sum := summary(s.st.Actions)
	if a := sum["a.mp3"]; !a.Played || *a.Position != 990 {
		t.Fatalf("a.mp3 = %+v, want played at 990", a)
	}
	if b := sum["b.mp3"]; b.Action != "play" || !b.Played {
		t.Fatalf("b.mp3 = %+v, want delete not to hide the play", b)
	}
}
