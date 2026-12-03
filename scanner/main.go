// Command kvantscan checks how ready public TLS endpoints are for the
// post-quantum transition. It performs one ordinary TLS handshake per host
// (plus one PQ-only probe when needed), the same work a browser does when it
// opens a page, and records the negotiated key exchange and certificate.
package main

import (
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net"
	"os"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

const toolVersion = "1.0.0"

type Target struct {
	Host   string `json:"host"`
	Sector string `json:"sector"`
}

type Result struct {
	Host          string   `json:"host"`
	Sector        string   `json:"sector"`
	Reachable     bool     `json:"reachable"`
	Error         string   `json:"error,omitempty"`
	TLSVersion    string   `json:"tls_version,omitempty"`
	KeyExchange   string   `json:"key_exchange,omitempty"`
	PQKeyExchange bool     `json:"pq_key_exchange"`
	PQSupported   bool     `json:"pq_supported"`
	CertKey       string   `json:"cert_key,omitempty"`
	CertKeyBits   int      `json:"cert_key_bits,omitempty"`
	CertSigAlg    string   `json:"cert_sig_alg,omitempty"`
	CertIssuer    string   `json:"cert_issuer,omitempty"`
	CertNotAfter  string   `json:"cert_not_after,omitempty"`
	CertValid     bool     `json:"cert_valid"`
	PQCert        bool     `json:"pq_cert"`
	Score         int      `json:"score"`
	Grade         string   `json:"grade"`
	Findings      []string `json:"findings"`
	HandshakeMs   int64    `json:"handshake_ms,omitempty"`
}

type Report struct {
	Tool      string   `json:"tool"`
	Version   string   `json:"version"`
	GoVersion string   `json:"go_version"`
	ScannedAt string   `json:"scanned_at"`
	Results   []Result `json:"results"`
}

func main() {
	in := flag.String("targets", "targets.json", "JSON list of {host, sector}")
	out := flag.String("out", "scan.json", "full per-host report")
	pub := flag.String("public", "", "optional sector-level anonymised summary for publishing")
	workers := flag.Int("workers", 4, "parallel handshakes")
	timeout := flag.Duration("timeout", 8*time.Second, "per-handshake timeout")
	from := flag.String("from", "", "rebuild -public from an earlier full report without scanning")
	flag.Parse()

	if *from != "" {
		var rep Report
		b, err := os.ReadFile(*from)
		if err == nil {
			err = json.Unmarshal(b, &rep)
		}
		if err == nil {
			err = writeJSON(*pub, summarize(rep))
		}
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}

	targets, err := loadTargets(*in)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	results := make([]Result, len(targets))
	jobs := make(chan int)
	var wg sync.WaitGroup
	for w := 0; w < *workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range jobs {
				results[i] = scan(targets[i], *timeout)
				r := results[i]
				fmt.Fprintf(os.Stderr, "%-28s %-3s %-22s %s\n", r.Host, r.Grade, r.KeyExchange, r.Error)
			}
		}()
	}
	for i := range targets {
		jobs <- i
	}
	close(jobs)
	wg.Wait()

	sort.Slice(results, func(a, b int) bool {
		if results[a].Sector != results[b].Sector {
			return results[a].Sector < results[b].Sector
		}
		return results[a].Host < results[b].Host
	})

	rep := Report{Tool: "kvantscan", Version: toolVersion, GoVersion: runtime.Version(),
		ScannedAt: time.Now().UTC().Format(time.RFC3339), Results: results}
	if err := writeJSON(*out, rep); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	if *pub != "" {
		if err := writeJSON(*pub, summarize(rep)); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	}
}

func loadTargets(path string) ([]Target, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var t []Target
	if err := json.Unmarshal(b, &t); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return t, nil
}

func writeJSON(path string, v any) error {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(b, '\n'), 0o644)
}

func isPQ(c tls.CurveID) bool {
	return c == tls.X25519MLKEM768 || c == tls.SecP256r1MLKEM768 || c == tls.SecP384r1MLKEM1024
}

func handshake(host string, timeout time.Duration, curves []tls.CurveID, verify bool) (*tls.ConnectionState, time.Duration, error) {
	cfg := &tls.Config{
		ServerName:         host,
		MinVersion:         tls.VersionTLS10,
		CurvePreferences:   curves,
		InsecureSkipVerify: !verify,
	}
	d := &net.Dialer{Timeout: timeout}
	start := time.Now()
	conn, err := tls.DialWithDialer(d, "tcp", net.JoinHostPort(host, "443"), cfg)
	if err != nil {
		return nil, 0, err
	}
	defer conn.Close()
	st := conn.ConnectionState()
	return &st, time.Since(start), nil
}

func scan(t Target, timeout time.Duration) Result {
	r := Result{Host: t.Host, Sector: t.Sector, Findings: []string{}}

	st, dur, err := handshake(t.Host, timeout, nil, true)
	if err == nil {
		r.CertValid = true
	} else {
		var certErr *tls.CertificateVerificationError
		if !errors.As(err, &certErr) && !strings.Contains(err.Error(), "x509") {
			r.Error = shortErr(err)
			r.Grade = "-"
			return r
		}
		st, dur, err = handshake(t.Host, timeout, nil, false)
		if err != nil {
			r.Error = shortErr(err)
			r.Grade = "-"
			return r
		}
		r.Findings = append(r.Findings, "cert_untrusted")
	}

	r.Reachable = true
	r.HandshakeMs = dur.Milliseconds()
	r.TLSVersion = tls.VersionName(st.Version)
	r.KeyExchange = curveName(st.CurveID, st.Version)
	r.PQKeyExchange = isPQ(st.CurveID)
	r.PQSupported = r.PQKeyExchange

	if !r.PQKeyExchange && st.Version == tls.VersionTLS13 {
		if pst, _, perr := handshake(t.Host, timeout, []tls.CurveID{tls.X25519MLKEM768, tls.SecP256r1MLKEM768}, false); perr == nil && isPQ(pst.CurveID) {
			r.PQSupported = true
			r.Findings = append(r.Findings, "pq_supported_not_preferred")
		}
	}

	if len(st.PeerCertificates) > 0 {
		leaf := st.PeerCertificates[0]
		r.CertKey, r.CertKeyBits = keyInfo(leaf)
		r.CertSigAlg = leaf.SignatureAlgorithm.String()
		r.CertIssuer = firstNonEmpty(leaf.Issuer.CommonName, strings.Join(leaf.Issuer.Organization, ","))
		r.CertNotAfter = leaf.NotAfter.UTC().Format("2006-01-02")
		r.PQCert = strings.Contains(strings.ToUpper(r.CertKey), "ML-DSA") || strings.Contains(strings.ToUpper(r.CertSigAlg), "ML-DSA")
	}

	score(&r)
	return r
}

func score(r *Result) {
	s := 0
	switch {
	case r.PQKeyExchange:
		s += 50
	case r.PQSupported:
		s += 40
	default:
		r.Findings = append(r.Findings, "no_pq_key_exchange")
	}
	switch r.TLSVersion {
	case "TLS 1.3":
		s += 20
	case "TLS 1.2":
		s += 8
		r.Findings = append(r.Findings, "no_tls13")
	default:
		r.Findings = append(r.Findings, "legacy_tls")
	}
	switch {
	case r.PQCert:
		s += 15
	case r.CertKey == "ECDSA" || r.CertKey == "Ed25519" || (r.CertKey == "RSA" && r.CertKeyBits >= 3072):
		s += 12
	case r.CertKey == "RSA" && r.CertKeyBits >= 2048:
		s += 8
	default:
		r.Findings = append(r.Findings, "weak_cert_key")
	}
	if strings.Contains(r.CertSigAlg, "SHA1") || strings.Contains(r.CertSigAlg, "MD5") {
		r.Findings = append(r.Findings, "weak_cert_hash")
	} else {
		s += 5
	}
	if r.CertValid {
		s += 10
	}
	if !r.PQCert {
		r.Findings = append(r.Findings, "classical_cert")
	}
	r.Score = s
	switch {
	case s >= 85:
		r.Grade = "A"
	case s >= 70:
		r.Grade = "B"
	case s >= 50:
		r.Grade = "C"
	case s >= 35:
		r.Grade = "D"
	default:
		r.Grade = "F"
	}
}

func keyInfo(c *x509.Certificate) (string, int) {
	switch k := c.PublicKey.(type) {
	case *rsa.PublicKey:
		return "RSA", k.N.BitLen()
	case *ecdsa.PublicKey:
		return "ECDSA", k.Curve.Params().BitSize
	case ed25519.PublicKey:
		return "Ed25519", 256
	}
	return c.PublicKeyAlgorithm.String(), 0
}

func curveName(c tls.CurveID, v uint16) string {
	if c == 0 {
		if v < tls.VersionTLS13 {
			return "RSA/legacy"
		}
		return "unknown"
	}
	return c.String()
}

func shortErr(err error) string {
	s := err.Error()
	switch {
	case strings.Contains(s, "timeout"):
		return "timeout"
	case strings.Contains(s, "no such host"):
		return "dns"
	case strings.Contains(s, "refused"):
		return "refused"
	case strings.Contains(s, "reset"):
		return "reset"
	}
	if len(s) > 80 {
		s = s[:80]
	}
	return s
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}

type SectorSummary struct {
	Sector        string         `json:"sector"`
	Hosts         int            `json:"hosts"`
	Reachable     int            `json:"reachable"`
	PQKeyExchange int            `json:"pq_key_exchange"`
	PQSupported   int            `json:"pq_supported"`
	TLS13         int            `json:"tls13"`
	PQCert        int            `json:"pq_cert"`
	AvgScore      float64        `json:"avg_score"`
	Grades        map[string]int `json:"grades"`
	KeyExchanges  map[string]int `json:"key_exchanges"`
	CertKeys      map[string]int `json:"cert_keys"`
	Scores        []int          `json:"scores"`
	Points        []Point        `json:"points"`
}

// Point is one anonymous host: no name, only its score and class.
type Point struct {
	Score int    `json:"s"`
	Class string `json:"c"` // pq | pq-opt | tls13 | legacy
}

func classOf(r Result) string {
	switch {
	case r.PQKeyExchange:
		return "pq"
	case r.PQSupported:
		return "pq-opt"
	case r.TLSVersion == "TLS 1.3":
		return "tls13"
	}
	return "legacy"
}

type PublicReport struct {
	Tool      string          `json:"tool"`
	Version   string          `json:"version"`
	ScannedAt string          `json:"scanned_at"`
	Method    string          `json:"method"`
	Total     SectorSummary   `json:"total"`
	Sectors   []SectorSummary `json:"sectors"`
}

func summarize(rep Report) PublicReport {
	by := map[string]*SectorSummary{}
	total := &SectorSummary{Sector: "all", Grades: map[string]int{}, KeyExchanges: map[string]int{}, CertKeys: map[string]int{}}
	for _, r := range rep.Results {
		s := by[r.Sector]
		if s == nil {
			s = &SectorSummary{Sector: r.Sector, Grades: map[string]int{}, KeyExchanges: map[string]int{}, CertKeys: map[string]int{}}
			by[r.Sector] = s
		}
		for _, x := range []*SectorSummary{s, total} {
			x.Hosts++
			if !r.Reachable {
				continue
			}
			x.Reachable++
			if r.PQKeyExchange {
				x.PQKeyExchange++
			}
			if r.PQSupported {
				x.PQSupported++
			}
			if r.TLSVersion == "TLS 1.3" {
				x.TLS13++
			}
			if r.PQCert {
				x.PQCert++
			}
			x.Grades[r.Grade]++
			x.KeyExchanges[r.KeyExchange]++
			ck := r.CertKey
			if r.CertKeyBits > 0 {
				ck = fmt.Sprintf("%s-%d", r.CertKey, r.CertKeyBits)
			}
			x.CertKeys[ck]++
			x.Scores = append(x.Scores, r.Score)
			x.Points = append(x.Points, Point{Score: r.Score, Class: classOf(r)})
		}
	}
	finish := func(x *SectorSummary) {
		sort.Ints(x.Scores)
		sort.Slice(x.Points, func(a, b int) bool { return x.Points[a].Score > x.Points[b].Score })
		sum := 0
		for _, v := range x.Scores {
			sum += v
		}
		if len(x.Scores) > 0 {
			x.AvgScore = float64(sum*10/len(x.Scores)) / 10
		}
	}
	out := PublicReport{Tool: rep.Tool, Version: rep.Version, ScannedAt: rep.ScannedAt,
		Method: "one TLS handshake per host on port 443, plus one PQ-only probe for TLS 1.3 hosts that chose a classical group"}
	for _, s := range by {
		finish(s)
		out.Sectors = append(out.Sectors, *s)
	}
	finish(total)
	out.Total = *total
	sort.Slice(out.Sectors, func(a, b int) bool { return out.Sectors[a].Sector < out.Sectors[b].Sector })
	return out
}
