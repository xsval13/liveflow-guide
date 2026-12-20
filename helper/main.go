// LiveFlow Helper v3. No playlist, signing key or credentials are stored on disk.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const host = "127.0.0.1:47801"
const origin = "https://liveflow-tv.lubosvacina.workers.dev"

var auth string // -ldflags, SHA-256 of the scoped playback token
var vlc string
var external struct {
	sync.Mutex
	path, target string
	cancel       context.CancelFunc
}
var rangeRE = regexp.MustCompile("^bytes=[0-9]+-[0-9]*$")

func public(ip net.IP) bool {
	return ip != nil && ip.IsGlobalUnicast() && !ip.IsPrivate() && !ip.IsLoopback() && !ip.IsLinkLocalUnicast() && !(ip.To4() != nil && ip.To4()[0] == 100 && ip.To4()[1]&192 == 64)
}
func allowed(u *url.URL) bool {
	return u != nil && (u.Scheme == "http" || u.Scheme == "https") && u.User == nil && u.Hostname() != "" && u.Hostname() != "localhost" && len(u.String()) < 8192
}

var provider = &http.Client{Transport: &http.Transport{
	ResponseHeaderTimeout: 25 * time.Second, IdleConnTimeout: 60 * time.Second,
	DialContext: func(ctx context.Context, network, address string) (net.Conn, error) {
		h, p, err := net.SplitHostPort(address)
		if err != nil {
			return nil, err
		}
		list, err := net.DefaultResolver.LookupIPAddr(ctx, h)
		if err != nil {
			return nil, err
		}
		for _, a := range list {
			if public(a.IP) {
				d := net.Dialer{Timeout: 12 * time.Second}
				c, e := d.DialContext(ctx, network, net.JoinHostPort(a.IP.String(), p))
				if e == nil {
					return c, nil
				}
			}
		}
		return nil, fmt.Errorf("unavailable")
	},
}, CheckRedirect: func(r *http.Request, via []*http.Request) error {
	if !allowed(r.URL) || len(via) > 5 || via[len(via)-1].URL.Scheme == "https" && r.URL.Scheme != "https" {
		return http.ErrUseLastResponse
	}
	return nil
}}

type input struct {
	URL   string
	Track int
	Range string
}

func stop() {
	external.Lock()
	defer external.Unlock()
	if external.cancel != nil {
		external.cancel()
	}
	external.path = ""
	external.target = ""
	external.cancel = nil
}
func play(w http.ResponseWriter, target string) {
	if vlc == "" {
		w.WriteHeader(503)
		return
	}
	stop()
	var b [24]byte
	if _, err := rand.Read(b[:]); err != nil {
		w.WriteHeader(500)
		return
	}
	path := "/watch/" + hex.EncodeToString(b[:]) + ".ts"
	ctx, cancel := context.WithCancel(context.Background())
	external.Lock()
	external.path = path
	external.target = target
	external.cancel = cancel
	external.Unlock()
	cmd := exec.CommandContext(ctx, vlc, "--no-one-instance", "--no-qt-recentplay", "--play-and-exit", "http://"+host+path)
	if err := cmd.Start(); err != nil {
		stop()
		w.WriteHeader(503)
		return
	}
	go func() {
		cmd.Wait()
		cancel()
		external.Lock()
		defer external.Unlock()
		if external.path == path {
			external.target = ""
			external.path = ""
			external.cancel = nil
		}
	}()
	w.WriteHeader(204)
}
func pipe(w http.ResponseWriter, src io.Reader) {
	buf := make([]byte, 64*1024)
	fl, _ := w.(http.Flusher)
	for {
		n, e := src.Read(buf)
		if n > 0 {
			if _, err := w.Write(buf[:n]); err != nil {
				return
			}
			if fl != nil {
				fl.Flush()
			}
		}
		if e != nil {
			return
		}
	}
}
func serve(w http.ResponseWriter, r *http.Request, x input, action string) {
	u, err := url.Parse(x.URL)
	if err != nil || !allowed(u) || x.Track < 0 || x.Track > 16 {
		w.WriteHeader(400)
		return
	}
	if action == "/vlc" {
		play(w, x.URL)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), "GET", x.URL, nil)
	if err != nil {
		w.WriteHeader(400)
		return
	}
	req.Header.Set("User-Agent", "LiveFlowTV/0.6")
	if rangeRE.MatchString(x.Range) {
		req.Header.Set("Range", x.Range)
	}
	res, err := provider.Do(req)
	if err != nil {
		w.WriteHeader(502)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 && res.StatusCode != 206 {
		if res.StatusCode < 400 {
			w.WriteHeader(502)
		} else {
			w.WriteHeader(res.StatusCode)
		}
		return
	}
	if action == "/audio" {
		if vlc == "" {
			w.WriteHeader(503)
			return
		}
		ctx, cancel := context.WithCancel(r.Context())
		defer cancel()
		cmd := exec.CommandContext(ctx, vlc, "-I", "dummy", "--ignore-config", "--no-media-library", "--no-one-instance", "--play-and-exit", "--no-sout-all", "--demux=ts", fmt.Sprintf("--audio-track=%d", x.Track), "--sout", "#transcode{acodec=mp4a,ab=160,channels=2,samplerate=48000}:std{access=file,mux=ts,dst=-}", "fd://0")
		hideWindow(cmd)
		// Parse the programme map from the same input passed to VLC.
		prefix := make([]byte, 194016)
		n, _ := io.ReadFull(res.Body, prefix)
		prefix = prefix[:n]
		if n == 0 {
			w.WriteHeader(502)
			return
		}
		w.Header().Set("X-LiveFlow-Audio", audioNames(prefix))
		cmd.Stdin = io.MultiReader(bytes.NewReader(prefix), res.Body)
		out, err := cmd.StdoutPipe()
		if err != nil || cmd.Start() != nil {
			w.WriteHeader(502)
			return
		}
		w.Header().Set("Content-Type", "video/mp2t")
		pipe(w, out)
		cancel()
		res.Body.Close()
		cmd.Wait()
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	if action == "/watch" {
		w.Header().Set("Content-Type", "video/mp2t")
	}
	if action == "/relay" {
		w.Header().Set("X-LiveFlow-Base", res.Request.URL.String())
	}
	for _, k := range []string{"Content-Range", "Content-Length", "Accept-Ranges"} {
		if s := res.Header.Get(k); s != "" {
			w.Header().Set(k, s)
		}
	}
	w.WriteHeader(res.StatusCode)
	if r.Method != "HEAD" {
		pipe(w, res.Body)
	}
}
func audioNames(b []byte) string {
	var tracks []string
	for len(b) >= 188 {
		p := b[:188]
		b = b[188:]
		if p[0] != 71 || p[1]&64 == 0 || p[3]&16 == 0 {
			continue
		}
		i := 4
		if p[3]&32 != 0 {
			i += 1 + int(p[4])
		}
		if i >= 188 {
			continue
		}
		i += 1 + int(p[i])
		if i+12 >= 188 || p[i] != 2 {
			continue
		}
		end := i + 3 + int(p[i+1]&15)*256 + int(p[i+2]) - 4
		i += 12 + int(p[i+10]&15)*256 + int(p[i+11])
		for i+5 <= end && i+5 <= 188 {
			typ := p[i]
			j := i + 5 + int(p[i+3]&15)*256 + int(p[i+4])
			lang := ""
			isAudio := typ == 3 || typ == 4 || typ == 15 || typ == 17 || typ == 129 || typ == 135
			for k := i + 5; k+2 <= j && k+2 <= 188; {
				size := int(p[k+1])
				if k+2+size > 188 || k+2+size > j {
					break
				}
				if p[k] == 10 && size >= 3 {
					for _, c := range p[k+2 : k+5] {
						if c >= 'a' && c <= 'z' {
							lang += string(c - 32)
						}
					}
				}
				if p[k] == 106 || p[k] == 122 || p[k] == 123 {
					isAudio = true
				}
				k += 2 + size
			}
			if isAudio {
				tracks = append(tracks, strings.TrimSpace(fmt.Sprintf("Track %d %s", len(tracks)+1, lang)))
			}
			i = j
		}
		if len(tracks) > 0 {
			break
		}
	}
	return strings.Join(tracks, "|")
}
func handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if r.Host != host {
		w.WriteHeader(403)
		return
	}
	path := r.URL.Path
	if strings.HasPrefix(path, "/watch/") && r.Header.Get("Origin") == "" && (r.Method == "HEAD" || r.Method == "GET") {
		external.Lock()
		ok := path == external.path
		target := external.target
		external.Unlock()
		if !ok || target == "" {
			w.WriteHeader(404)
			return
		}
		serve(w, r, input{URL: target}, "/watch")
		return
	}
	if r.Header.Get("Origin") != origin {
		w.WriteHeader(403)
		return
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", origin)
	h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
	h.Set("Access-Control-Allow-Private-Network", "true")
	h.Set("Access-Control-Expose-Headers", "X-LiveFlow-Base, X-LiveFlow-Audio, Content-Range")
	if r.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}
	if path == "/ping" && r.Method == "GET" {
		h.Set("Content-Type", "application/json")
		fmt.Fprintf(w, "{\"liveflow\":\"helper\",\"v\":3,\"sound\":%t,\"vlc\":%t}", vlc != "", vlc != "")
		return
	}
	if r.Method != "POST" {
		w.WriteHeader(405)
		return
	}
	token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	sum := sha256.Sum256([]byte(token))
	if len(token) != 64 || hex.EncodeToString(sum[:]) != auth {
		w.WriteHeader(401)
		return
	}
	if path == "/stop" {
		stop()
		w.WriteHeader(204)
		return
	}
	if path != "/relay" && path != "/audio" && path != "/vlc" {
		w.WriteHeader(404)
		return
	}
	var x input
	if json.NewDecoder(io.LimitReader(r.Body, 16384)).Decode(&x) != nil {
		w.WriteHeader(400)
		return
	}
	serve(w, r, x, path)
}
func main() {
	if len(auth) != 64 {
		fmt.Println("Missing build configuration.")
		return
	}
	for _, root := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)")} {
		f := filepath.Join(root, "VideoLAN", "VLC", "vlc.exe")
		if filepath.IsAbs(f) {
			if _, err := os.Stat(f); err == nil {
				vlc = f
				break
			}
		}
	}
	fmt.Println("LiveFlow Helper 3  |  " + origin)
	if vlc != "" {
		fmt.Println("VLC ready · external playback and AAC sound")
	} else {
		fmt.Println("Install VLC in Program Files for audio conversion and external playback.")
	}
	fmt.Println("Keep this window open while watching. Close it to stop.")
	srv := &http.Server{Addr: host, Handler: http.HandlerFunc(handle), ReadHeaderTimeout: 8 * time.Second, IdleTimeout: 60 * time.Second}
	if err := srv.ListenAndServe(); err != nil {
		fmt.Println("Helper already running or port 47801 unavailable.")
	}
}
