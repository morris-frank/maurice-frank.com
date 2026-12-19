// podsync: a single-user gpodder.net API v2 server for AntennaPod, plus a
// public read of which episodes have been listened to.
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

type Action struct {
	Podcast   string `json:"podcast"`
	Episode   string `json:"episode"`
	GUID      string `json:"guid,omitempty"`
	Device    string `json:"device,omitempty"`
	Action    string `json:"action"`
	Timestamp string `json:"timestamp,omitempty"`
	Started   *int   `json:"started,omitempty"`
	Position  *int   `json:"position,omitempty"`
	Total     *int   `json:"total,omitempty"`
	Uploaded  int64  `json:"uploaded"` // server "since" clock
}

type Sub struct {
	At      int64 `json:"at"`
	Removed bool  `json:"removed"`
}

type Device struct {
	ID      string `json:"id"`
	Caption string `json:"caption"`
	Type    string `json:"type"`
}

type State struct {
	Clock   int64              `json:"clock"`
	Devices map[string]*Device `json:"devices"`
	Subs    map[string]*Sub    `json:"subs"`
	Actions []Action           `json:"actions"`
}

type Server struct {
	mu       sync.Mutex
	path     string
	user     string
	password string
	st       State
}

// tick returns a strictly increasing epoch-seconds timestamp for "since".
func (s *Server) tick() int64 {
	now := time.Now().Unix()
	if now <= s.st.Clock {
		now = s.st.Clock + 1
	}
	s.st.Clock = now
	return now
}

func (s *Server) load() error {
	s.st = State{Devices: map[string]*Device{}, Subs: map[string]*Sub{}}
	b, err := os.ReadFile(s.path)
	if os.IsNotExist(err) {
		return nil
	} else if err != nil {
		return err
	}
	return json.Unmarshal(b, &s.st)
}

func (s *Server) save() error {
	b, err := json.Marshal(s.st)
	if err != nil {
		return err
	}
	return os.WriteFile(s.path, b, 0o600)
}

// actionsSince returns actions uploaded after since and the current clock.
func (s *Server) actionsSince(since int64, podcast, device string) ([]Action, int64) {
	out := []Action{}
	for _, a := range s.st.Actions {
		if a.Uploaded > since && (podcast == "" || a.Podcast == podcast) && (device == "" || a.Device == device) {
			out = append(out, a)
		}
	}
	return out, s.st.Clock
}

type Summary struct {
	Action    string `json:"action"`
	Position  *int   `json:"position"`
	Total     *int   `json:"total"`
	Timestamp string `json:"timestamp"`
	Played    bool   `json:"played"`
}

// summary keeps the latest action per episode URL; play/new (listening state)
// outrank download/delete, which say nothing about having listened.
func summary(actions []Action) map[string]Summary {
	rank := func(a string) int {
		if a == "play" || a == "new" {
			return 1
		}
		return 0
	}
	latest := map[string]Action{}
	for _, a := range actions {
		cur, ok := latest[a.Episode]
		if !ok || rank(a.Action) > rank(cur.Action) ||
			(rank(a.Action) == rank(cur.Action) && a.Timestamp >= cur.Timestamp) {
			latest[a.Episode] = a
		}
	}
	out := map[string]Summary{}
	for url, a := range latest {
		played := a.Action == "play" && a.Position != nil && a.Total != nil && *a.Total > 0 && *a.Position >= *a.Total-30
		out[url] = Summary{a.Action, a.Position, a.Total, a.Timestamp, played}
	}
	return out
}

func (s *Server) token() string {
	m := hmac.New(sha256.New, []byte(s.password))
	m.Write([]byte(s.user))
	return hex.EncodeToString(m.Sum(nil))
}

func (s *Server) authed(r *http.Request) bool {
	if u, p, ok := r.BasicAuth(); ok {
		return subtle.ConstantTimeCompare([]byte(u), []byte(s.user)) == 1 &&
			subtle.ConstantTimeCompare([]byte(p), []byte(s.password)) == 1
	}
	c, err := r.Cookie("sessionid")
	return err == nil && subtle.ConstantTimeCompare([]byte(c.Value), []byte(s.token())) == 1
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func since(r *http.Request) int64 {
	n, _ := strconv.ParseInt(r.URL.Query().Get("since"), 10, 64)
	return n
}

func (s *Server) public(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "*")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=60")
	s.mu.Lock()
	defer s.mu.Unlock()
	writeJSON(w, map[string]any{"updated": s.st.Clock, "episodes": summary(s.st.Actions)})
}

// api serves /api/2/{kind}/{user}[/{device}].json.
func (s *Server) api(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/2/"), ".json"), "/")
	if len(parts) < 2 || parts[1] != s.user {
		http.Error(w, "unknown user", http.StatusUnauthorized)
		return
	}
	kind, device := parts[0], ""
	if kind == "auth" && len(parts) == 3 {
		kind, device = "auth/"+parts[2], ""
	} else if len(parts) == 3 {
		device = parts[2]
	}
	if !s.authed(r) {
		w.Header().Set("WWW-Authenticate", `Basic realm="podsync"`)
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	post := r.Method == http.MethodPost
	switch {
	case kind == "auth/login":
		http.SetCookie(w, &http.Cookie{Name: "sessionid", Value: s.token(), Path: "/", HttpOnly: true, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https", MaxAge: 365 * 86400})
		writeJSON(w, map[string]any{})
	case kind == "auth/logout":
		http.SetCookie(w, &http.Cookie{Name: "sessionid", Path: "/", MaxAge: -1})
		writeJSON(w, map[string]any{})
	case kind == "devices" && device == "":
		ids := make([]string, 0, len(s.st.Devices))
		for id := range s.st.Devices {
			ids = append(ids, id)
		}
		sort.Strings(ids)
		out := []map[string]any{}
		for _, id := range ids {
			d := s.st.Devices[id]
			out = append(out, map[string]any{"id": d.ID, "caption": d.Caption, "type": d.Type, "subscriptions": 0})
		}
		writeJSON(w, out)
	case kind == "devices" && post:
		var body struct{ Caption, Type string }
		json.NewDecoder(r.Body).Decode(&body)
		d := s.st.Devices[device]
		if d == nil {
			d = &Device{ID: device, Type: "other"}
			s.st.Devices[device] = d
		}
		if body.Caption != "" {
			d.Caption = body.Caption
		}
		if body.Type != "" {
			d.Type = body.Type
		}
		s.persist(w, map[string]any{})
	case kind == "subscriptions" && post:
		var body struct{ Add, Remove []string }
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		ts := s.tick()
		for _, u := range body.Add {
			s.st.Subs[u] = &Sub{At: ts}
		}
		for _, u := range body.Remove {
			s.st.Subs[u] = &Sub{At: ts, Removed: true}
		}
		s.persist(w, map[string]any{"timestamp": ts, "update_urls": [][2]string{}})
	case kind == "subscriptions":
		add, remove, n := []string{}, []string{}, since(r)
		for u, sub := range s.st.Subs {
			if sub.At > n {
				if sub.Removed {
					remove = append(remove, u)
				} else {
					add = append(add, u)
				}
			}
		}
		sort.Strings(add)
		sort.Strings(remove)
		writeJSON(w, map[string]any{"add": add, "remove": remove, "timestamp": s.st.Clock})
	case kind == "episodes" && post:
		var actions []Action
		if err := json.NewDecoder(r.Body).Decode(&actions); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		ts := s.tick()
		for _, a := range actions {
			a.Action = strings.ToLower(a.Action)
			if a.Timestamp == "" {
				a.Timestamp = time.Unix(ts, 0).UTC().Format("2006-01-02T15:04:05")
			}
			a.Uploaded = ts
			s.st.Actions = append(s.st.Actions, a)
		}
		s.persist(w, map[string]any{"timestamp": ts, "update_urls": [][2]string{}})
	case kind == "episodes":
		q := r.URL.Query()
		actions, ts := s.actionsSince(since(r), q.Get("podcast"), q.Get("device"))
		writeJSON(w, map[string]any{"actions": actions, "timestamp": ts})
	case kind == "sync-devices":
		writeJSON(w, map[string]any{"synchronized": []any{}, "not-synchronized": []any{}})
	case kind == "updates":
		add, remove := []string{}, []string{}
		writeJSON(w, map[string]any{"add": add, "remove": remove, "updates": []any{}, "timestamp": s.st.Clock})
	default:
		http.NotFound(w, r)
	}
}

func (s *Server) persist(w http.ResponseWriter, v any) {
	if err := s.save(); err != nil {
		log.Print(err)
		http.Error(w, "storage error", http.StatusInternalServerError)
		return
	}
	writeJSON(w, v)
}

func main() {
	dir := os.Getenv("DATA_DIR")
	if dir == "" {
		dir = "data"
	}
	os.MkdirAll(dir, 0o700)
	s := &Server{path: filepath.Join(dir, "podsync.json"), user: os.Getenv("PODSYNC_USER"), password: os.Getenv("PODSYNC_PASSWORD")}
	if s.user == "" || s.password == "" {
		log.Fatal("PODSYNC_USER and PODSYNC_PASSWORD are required")
	}
	if err := s.load(); err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/2/", s.api)
	mux.HandleFunc("/public/episodes.json", s.public)
	mux.HandleFunc("/{$}", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("podsync\n")) })
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
