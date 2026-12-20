// LiveFlow helper: lets LiveFlow TV in the browser reach an IPTV provider that refuses Cloudflare.
//
// It runs on your PC and listens only on this computer (127.0.0.1:47800). The web page sends it the
// same requests it would send to the Cloudflare relay; the helper forwards them to the provider from
// your own internet connection, as the LG app does. Only requests carrying the LiveFlow token (made
// from your private key) and coming from the LiveFlow web page are accepted.
package main

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"
)

const (
	listen  = "127.0.0.1:47800"
	auth    = "af54606dcf16a7665dfe002190bf00aa68611beaf84474dbcc44fa355a98126e"
	webPage = "https://liveflow-tv.lubosvacina.workers.dev"
	version = "1"
)

var (
	agents   = []string{"VLC/3.0.20 LibVLC/3.0.20", "IPTVSmartersPlayer", "okhttp/4.12.0", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Lavf/60.16.100"}
	relayRe  = regexp.MustCompile(`^/p/([0-9a-f]{64})/([A-Za-z0-9_-]{8,})$`)
	uriAttr  = regexp.MustCompile(`URI="([^"]+)"`)
	origins  = map[string]bool{webPage: true}
	upstream = &http.Client{
		Transport: &http.Transport{
			Proxy:                 http.ProxyFromEnvironment,
			DialContext:           (&net.Dialer{Timeout: 15 * time.Second, KeepAlive: 30 * time.Second}).DialContext,
			ResponseHeaderTimeout: 25 * time.Second,
			MaxIdleConnsPerHost:   8,
			IdleConnTimeout:       60 * time.Second,
		},
	}
)

func cors(w http.ResponseWriter, r *http.Request) bool {
	o := r.Header.Get("Origin")
	if o == "" || !origins[o] {
		return o == ""
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", o)
	h.Set("Vary", "Origin")
	h.Set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Range")
	h.Set("Access-Control-Allow-Private-Network", "true")
	h.Set("Access-Control-Expose-Headers", "Content-Length, Content-Range, X-LiveFlow-Upstream")
	return true
}

func b64url(s string) string { return base64.RawURLEncoding.EncodeToString([]byte(s)) }

func handle(w http.ResponseWriter, r *http.Request) {
	if !cors(w, r) {
		http.Error(w, "Only the LiveFlow web page can use this helper.", http.StatusForbidden)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if r.URL.Path == "/ping" {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"liveflow":"helper","v":%s}`, version)
		return
	}
	m := relayRe.FindStringSubmatch(r.URL.Path)
	if m == nil || len(m[2]) > 4000 {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	sum := sha256.Sum256([]byte(m[1]))
	if hex.EncodeToString(sum[:]) != auth {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	raw, err := base64.RawURLEncoding.DecodeString(m[2])
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	target, err := url.Parse(string(raw))
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.User != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	var resp *http.Response
	tries := 0
	for _, ua := range agents {
		req, _ := http.NewRequestWithContext(r.Context(), http.MethodGet, target.String(), nil)
		req.Header.Set("User-Agent", ua)
		req.Header.Set("Accept", "*/*")
		if rg := r.Header.Get("Range"); rg != "" {
			req.Header.Set("Range", rg)
		}
		if resp != nil {
			resp.Body.Close()
		}
		resp, err = upstream.Do(req)
		tries++
		if err != nil {
			if r.Context().Err() == nil {
				fmt.Println(time.Now().Format("15:04:05"), "provider unreachable:", target.Host)
			}
			http.Error(w, "Provider unreachable", http.StatusBadGateway)
			return
		}
		if resp.StatusCode != 401 && resp.StatusCode != 403 && resp.StatusCode != 451 {
			break
		}
	}
	defer resp.Body.Close()
	final := resp.Request.URL
	ctype := resp.Header.Get("Content-Type")
	if resp.StatusCode == 200 && (strings.HasSuffix(strings.ToLower(final.Path), ".m3u8") || strings.Contains(strings.ToLower(ctype), "mpegurl")) {
		via := func(u string) string {
			ref, err := url.Parse(strings.TrimSpace(u))
			if err != nil {
				return u
			}
			return "/p/" + m[1] + "/" + b64url(final.ResolveReference(ref).String())
		}
		var out strings.Builder
		sc := bufio.NewScanner(io.LimitReader(resp.Body, 8<<20))
		sc.Buffer(make([]byte, 64*1024), 1<<20)
		for sc.Scan() {
			line := strings.TrimRight(sc.Text(), "\r")
			t := strings.TrimSpace(line)
			if t != "" && !strings.HasPrefix(t, "#") {
				out.WriteString(via(t))
			} else {
				out.WriteString(uriAttr.ReplaceAllStringFunc(line, func(a string) string {
					return `URI="` + via(uriAttr.FindStringSubmatch(a)[1]) + `"`
				}))
			}
			out.WriteByte('\n')
		}
		w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
		if r.Method != http.MethodHead {
			io.WriteString(w, out.String())
		}
		return
	}
	h := w.Header()
	if ctype == "" {
		ctype = "application/octet-stream"
	}
	h.Set("Content-Type", ctype)
	for _, k := range []string{"Content-Length", "Content-Range", "Accept-Ranges"} {
		if v := resp.Header.Get(k); v != "" {
			h.Set(k, v)
		}
	}
	if resp.StatusCode >= 400 {
		h.Set("X-LiveFlow-Upstream", fmt.Sprintf("%d | helper | tries %d", resp.StatusCode, tries))
	}
	w.WriteHeader(resp.StatusCode)
	if r.Method == http.MethodHead {
		return
	}
	// Live MPEG-TS never ends: pass it on as it arrives.
	fl, _ := w.(http.Flusher)
	buf := make([]byte, 64*1024)
	for {
		n, err := resp.Body.Read(buf)
		if n > 0 {
			if _, werr := w.Write(buf[:n]); werr != nil {
				return
			}
			if fl != nil {
				fl.Flush()
			}
		}
		if err != nil {
			return
		}
	}
}

func main() {
	for _, o := range strings.Split(os.Getenv("LIVEFLOW_ORIGINS"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			origins[o] = true
		}
	}
	srv := &http.Server{Addr: listen, Handler: http.HandlerFunc(handle), ReadHeaderTimeout: 10 * time.Second}
	ln, err := net.Listen("tcp", listen)
	if err != nil {
		fmt.Println("LiveFlow helper is already running, or port 47800 is in use.")
		fmt.Println("Press Enter to close.")
		bufio.NewReader(os.Stdin).ReadString('\n')
		return
	}
	fmt.Println("LiveFlow helper " + version + " is running.")
	fmt.Println("Keep this window open (you can minimise it) and use LiveFlow at " + webPage)
	fmt.Println("Close this window to stop the helper.")
	_ = context.Background()
	if err := srv.Serve(ln); err != nil {
		fmt.Println(err)
	}
}
