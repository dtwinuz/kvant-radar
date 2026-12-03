// Command cbom builds a Cryptographic Bill of Materials (CycloneDX 1.6) for a
// source tree: which algorithms, protocols and certificates the code uses,
// where, and whether each one survives a cryptographically relevant quantum
// computer. It only reads files.
package main

import (
	"bufio"
	"crypto/ecdsa"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

const toolVersion = "1.0.0"

const (
	RiskBroken     = "quantum-broken"
	RiskWeak       = "classically-weak"
	RiskReview     = "review"
	RiskSafeLegacy = "grover-reduced"
	RiskSafe       = "quantum-safe"
)

type Rule struct {
	ID        string
	Name      string
	AssetType string
	Primitive string
	Level     int
	Risk      string
	Fix       string
	re        *regexp.Regexp
}

var rules = []Rule{
	{ID: "rsa", Name: "RSA", AssetType: "algorithm", Primitive: "pke", Level: 0, Risk: RiskBroken,
		Fix: "Shifrlash: ML-KEM-768 (hybrid X25519MLKEM768). Imzo: ML-DSA-65, o'tish davrida klassik + ML-DSA ikki imzo.",
		re: regexp.MustCompile(`\bRSA(CryptoServiceProvider|Cng|OpenSsl|PKCS1\w*|Engine|KeyPairGenerator|Parameters)?\b|\bRsa(KeyParameters|Engine|Signer|DigestSigner)\b|\bRS(256|384|512)\b|rsaEncryption`)},
	{ID: "ecc", Name: "ECDSA / ECDH (elliptik egri)", AssetType: "algorithm", Primitive: "signature", Level: 0, Risk: RiskBroken,
		Fix: "Imzo: ML-DSA-65; kalit kelishuvi: X25519MLKEM768 hybrid.",
		re: regexp.MustCompile(`\bECDsa\w*|\bECDiffieHellman\w*|\bECDSA\b|\bECDH\b|\bsecp(256|384|521)[rk]1\b|\bprime256v1\b|\bES(256|384|512)\b|\bX25519\b|\bEd25519\b|\bCurveP(256|384|521)\b`)},
	{ID: "dh-dsa", Name: "DH / DSA", AssetType: "algorithm", Primitive: "key-agree", Level: 0, Risk: RiskBroken,
		Fix: "ML-KEM yoki ML-DSA ga almashtiring.",
		re: regexp.MustCompile(`\bDSACryptoServiceProvider\b|\bDSA\.Create\b|\bDiffieHellman\b|\bDHParameters\b|\bdhparam\b`)},
	{ID: "eimzo", Name: "E-IMZO elektron imzo (milliy PKI)", AssetType: "algorithm", Primitive: "signature", Level: 0, Risk: RiskReview,
		Fix: "Algoritmni tashqi CA belgilaydi; ochiq kalitli bo'lsa kvantga zaif. Arxivga PQ muhr (pqseal) qo'shing, CA'dan PQ yo'l xaritasini so'rang.",
		re: regexp.MustCompile(`(?i)\be-?imzo\w*`)},
	{ID: "pkcs7", Name: "PKCS#7 / CMS imzolangan hujjat", AssetType: "related-crypto-material", Primitive: "signature", Level: 0, Risk: RiskReview,
		Fix: "Imzo algoritmi sertifikatga bog'liq; uzoq saqlanadigan hujjatlarga PQ kontr-imzo (pqseal).",
		re: regexp.MustCompile(`\bSignedCms\b|\bPkcs7\w*|\bPKCS7\b|\bCmsSigned\w*|\bpkcs7\b`)},
	{ID: "x509", Name: "X.509 sertifikat bilan ishlash", AssetType: "certificate", Primitive: "signature", Level: 0, Risk: RiskReview,
		Fix: "Sertifikat kalit turini tekshiring; kripto-chaqqonlik: algoritmni konfigdan tanlash imkonini tayyorlang.",
		re: regexp.MustCompile(`\bX509Certificate2?\b|\bX509Chain\b|\bX509Store\b|\bx509\.Certificate\b`)},
	{ID: "sha1", Name: "SHA-1", AssetType: "algorithm", Primitive: "hash", Level: 0, Risk: RiskWeak,
		Fix: "SHA-384 yoki SHA-512 (kamida SHA-256).",
		re: regexp.MustCompile(`\bSHA1(Managed|CryptoServiceProvider|Cng)?\b|\bHashAlgorithmName\.SHA1\b|\bHMACSHA1\b|"(?i:sha-?1)"|\bsha1\(`)},
	{ID: "md5", Name: "MD5", AssetType: "algorithm", Primitive: "hash", Level: 0, Risk: RiskWeak,
		Fix: "SHA-384; faqat checksum bo'lsa ham SHA-256.",
		re: regexp.MustCompile(`\bMD5(CryptoServiceProvider|Cng)?\b|\bHMACMD5\b|"(?i:md5)"|\bmd5\(`)},
	{ID: "des", Name: "DES / 3DES / RC2 / RC4", AssetType: "algorithm", Primitive: "block-cipher", Level: 0, Risk: RiskWeak,
		Fix: "AES-256-GCM.",
		re: regexp.MustCompile(`\bTripleDES\w*|\bDESCryptoServiceProvider\b|\bRC2CryptoServiceProvider\b|\bRC4\b|\bDESede\b|\b3DES\b`)},
	{ID: "tls-old", Name: "Eski TLS/SSL (SSL3, TLS 1.0/1.1)", AssetType: "protocol", Primitive: "other", Level: 0, Risk: RiskWeak,
		Fix: "Kamida TLS 1.2, maqsad TLS 1.3 + X25519MLKEM768.",
		re: regexp.MustCompile(`SecurityProtocolType\.(Ssl3|Tls|Tls11)\b|SslProtocols\.(Ssl2|Ssl3|Tls|Tls11)\b|\bTLSv1(\.1)?\b|\bSSLv3\b`)},
	{ID: "tls12", Name: "TLS 1.2", AssetType: "protocol", Primitive: "other", Level: 0, Risk: RiskReview,
		Fix: "TLS 1.3 ni yoqing: PQ kalit almashinuvi faqat TLS 1.3 da.",
		re: regexp.MustCompile(`SecurityProtocolType\.Tls12\b|SslProtocols\.Tls12\b|\bTLSv1\.2\b`)},
	{ID: "tls13", Name: "TLS 1.3", AssetType: "protocol", Primitive: "other", Level: 1, Risk: RiskSafeLegacy,
		Fix: "X25519MLKEM768 guruhini yoqing (OpenSSL 3.5+, Go 1.24+, nginx/Caddy yangi).",
		re: regexp.MustCompile(`SecurityProtocolType\.Tls13\b|SslProtocols\.Tls13\b|\bTLSv1\.3\b`)},
	{ID: "aes128", Name: "AES (kalit o'lchami noma'lum/128)", AssetType: "algorithm", Primitive: "block-cipher", Level: 1, Risk: RiskSafeLegacy,
		Fix: "Uzoq muddatli maxfiylik uchun AES-256 ni aniq belgilang.",
		re: regexp.MustCompile(`\bAes(Managed|Cng|CryptoServiceProvider|Gcm|Ccm)?\b|\bRijndaelManaged\b|\bAES-?128\w*`)},
	{ID: "aes256", Name: "AES-256", AssetType: "algorithm", Primitive: "block-cipher", Level: 5, Risk: RiskSafe,
		re: regexp.MustCompile(`\bAES-?256\w*`)},
	{ID: "sha256", Name: "SHA-256 / HMAC-SHA256", AssetType: "algorithm", Primitive: "hash", Level: 2, Risk: RiskSafeLegacy,
		Fix: "Yangi uzoq muddatli imzolar uchun SHA-384+.",
		re: regexp.MustCompile(`\bSHA256(Managed|CryptoServiceProvider|Cng)?\b|\bHMACSHA256\b|\bHashAlgorithmName\.SHA256\b|"(?i:sha-?256)"|\bHS256\b`)},
	{ID: "sha384", Name: "SHA-384 / SHA-512 / SHA-3", AssetType: "algorithm", Primitive: "hash", Level: 4, Risk: RiskSafe,
		re: regexp.MustCompile(`\bSHA(384|512)(Managed|CryptoServiceProvider|Cng)?\b|\bHMACSHA(384|512)\b|\bHashAlgorithmName\.SHA(384|512)\b|\bSHA3_\w+`)},
	{ID: "kdf", Name: "PBKDF2 / Rfc2898", AssetType: "algorithm", Primitive: "kdf", Level: 1, Risk: RiskReview,
		Fix: "Iteratsiya >= 600 000 (SHA-256) yoki Argon2id.",
		re: regexp.MustCompile(`\bRfc2898DeriveBytes\b|\bPBKDF2\b|\bpbkdf2\b`)},
	{ID: "pqc", Name: "Post-kvant (ML-KEM / ML-DSA / SLH-DSA)", AssetType: "algorithm", Primitive: "kem", Level: 3, Risk: RiskSafe,
		re: regexp.MustCompile(`\bML-?KEM\w*|\bMLKem\w*|\bML-?DSA\w*|\bMLDsa\w*|\bSLH-?DSA\w*|\bSlhDsa\w*|\bKyber\w*|\bDilithium\w*|X25519MLKEM768`)},
}

var codeExt = map[string]bool{
	".cs": true, ".cshtml": true, ".vb": true, ".js": true, ".ts": true, ".tsx": true, ".jsx": true, ".mjs": true,
	".go": true, ".py": true, ".java": true, ".kt": true, ".rs": true, ".php": true, ".rb": true,
	".config": true, ".json": true, ".yml": true, ".yaml": true, ".conf": true, ".toml": true,
	".sql": true, ".ps1": true, ".sh": true, ".proto": true, ".ini": true,
}

var certExt = map[string]bool{".cer": true, ".crt": true, ".pem": true, ".der": true}

var skipDir = map[string]bool{
	"bin": true, "obj": true, "packages": true, "node_modules": true, "dist": true,
	"vendor": true, "target": true, "build": true, "out": true, "lib": true,
}

type Occurrence struct {
	Location string `json:"location"`
	Line     int    `json:"line"`
	Snippet  string `json:"additionalContext,omitempty"`
}

type Asset struct {
	Rule        *Rule
	Occurrences []Occurrence
	Files       map[string]int
}

type CertAsset struct {
	Path     string
	Subject  string
	KeyAlg   string
	KeyBits  int
	SigAlg   string
	NotAfter time.Time
	SHA256   string
}

func main() {
	root := flag.String("root", ".", "source tree to scan")
	out := flag.String("out", "cbom.json", "CycloneDX 1.6 output")
	md := flag.String("md", "cbom.md", "human-readable report")
	name := flag.String("name", "", "component name (default: root folder name)")
	maxOcc := flag.Int("max-occurrences", 200, "occurrences kept per asset in the JSON")
	flag.Parse()

	abs, _ := filepath.Abs(*root)
	if *name == "" {
		*name = filepath.Base(abs)
	}

	assets := map[string]*Asset{}
	var certs []CertAsset
	files := 0

	err := filepath.WalkDir(abs, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			n := strings.ToLower(d.Name())
			if p != abs && (skipDir[n] || strings.HasPrefix(n, ".")) {
				return filepath.SkipDir
			}
			return nil
		}
		ext := strings.ToLower(filepath.Ext(p))
		rel, _ := filepath.Rel(abs, p)
		rel = filepath.ToSlash(rel)
		if certExt[ext] {
			if c, ok := readCert(p, rel); ok {
				certs = append(certs, c)
			}
			return nil
		}
		low := strings.ToLower(d.Name())
		if !codeExt[ext] || strings.Contains(low, ".min.") || strings.HasSuffix(low, "-min.js") {
			return nil
		}
		if info, err := d.Info(); err != nil || info.Size() > 1<<20 {
			return nil
		}
		files++
		scanFile(p, rel, assets, *maxOcc)
		return nil
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	ordered := orderAssets(assets)
	if err := writeCBOM(*out, *name, ordered, certs); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	if *md != "" {
		if err := writeMarkdown(*md, *name, files, ordered, certs); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	}
	fmt.Fprintf(os.Stderr, "scanned %d files, %d crypto assets, %d certificates\n", files, len(ordered), len(certs))
}

func scanFile(p, rel string, assets map[string]*Asset, maxOcc int) {
	f, err := os.Open(p)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64*1024), 1<<20)
	ext := strings.ToLower(filepath.Ext(p))
	noSnippet := ext == ".config" || ext == ".json" || ext == ".ini" || ext == ".yml" || ext == ".yaml" || ext == ".toml" || ext == ".conf"
	line := 0
	for sc.Scan() {
		line++
		text := sc.Text()
		trimmed := strings.TrimSpace(text)
		if trimmed == "" || strings.HasPrefix(trimmed, "using ") || strings.HasPrefix(trimmed, "import ") {
			continue
		}
		for i := range rules {
			r := &rules[i]
			if !r.re.MatchString(text) {
				continue
			}
			a := assets[r.ID]
			if a == nil {
				a = &Asset{Rule: r, Files: map[string]int{}}
				assets[r.ID] = a
			}
			a.Files[rel]++
			if len(a.Occurrences) < maxOcc {
				snip := trimmed
				if len(snip) > 140 {
					snip = snip[:140]
				}
				if noSnippet {
					snip = ""
				}
				a.Occurrences = append(a.Occurrences, Occurrence{Location: rel, Line: line, Snippet: snip})
			}
		}
	}
}

func readCert(p, rel string) (CertAsset, bool) {
	b, err := os.ReadFile(p)
	if err != nil || len(b) > 64*1024 {
		return CertAsset{}, false
	}
	if blk, _ := pem.Decode(b); blk != nil {
		b = blk.Bytes
	}
	c, err := x509.ParseCertificate(b)
	if err != nil {
		return CertAsset{}, false
	}
	ca := CertAsset{Path: rel, Subject: c.Subject.CommonName, SigAlg: c.SignatureAlgorithm.String(), NotAfter: c.NotAfter}
	switch k := c.PublicKey.(type) {
	case *rsa.PublicKey:
		ca.KeyAlg, ca.KeyBits = "RSA", k.N.BitLen()
	case *ecdsa.PublicKey:
		ca.KeyAlg, ca.KeyBits = "ECDSA", k.Curve.Params().BitSize
	default:
		ca.KeyAlg = c.PublicKeyAlgorithm.String()
	}
	sum := sha256.Sum256(c.Raw)
	ca.SHA256 = hex.EncodeToString(sum[:])
	return ca, true
}

var riskOrder = map[string]int{RiskBroken: 0, RiskWeak: 1, RiskReview: 2, RiskSafeLegacy: 3, RiskSafe: 4}

func orderAssets(m map[string]*Asset) []*Asset {
	var out []*Asset
	for _, a := range m {
		out = append(out, a)
	}
	sort.Slice(out, func(i, j int) bool {
		ri, rj := riskOrder[out[i].Rule.Risk], riskOrder[out[j].Rule.Risk]
		if ri != rj {
			return ri < rj
		}
		return count(out[i]) > count(out[j])
	})
	return out
}

func count(a *Asset) int {
	n := 0
	for _, v := range a.Files {
		n += v
	}
	return n
}

type cdx struct {
	BomFormat    string         `json:"bomFormat"`
	SpecVersion  string         `json:"specVersion"`
	SerialNumber string         `json:"serialNumber"`
	Version      int            `json:"version"`
	Metadata     map[string]any `json:"metadata"`
	Components   []any          `json:"components"`
}

func writeCBOM(path, name string, assets []*Asset, certs []CertAsset) error {
	now := time.Now().UTC().Format(time.RFC3339)
	h := sha256.Sum256([]byte(name + now))
	s := hex.EncodeToString(h[:16])
	doc := cdx{
		BomFormat:    "CycloneDX",
		SpecVersion:  "1.6",
		SerialNumber: fmt.Sprintf("urn:uuid:%s-%s-%s-%s-%s", s[0:8], s[8:12], s[12:16], s[16:20], s[20:32]),
		Version:      1,
		Metadata: map[string]any{
			"timestamp": now,
			"tools":     map[string]any{"components": []any{map[string]any{"type": "application", "name": "kvant-radar cbom", "version": toolVersion}}},
			"component": map[string]any{"type": "application", "name": name},
		},
		Components: []any{},
	}
	for _, a := range assets {
		r := a.Rule
		cp := map[string]any{"assetType": r.AssetType}
		switch r.AssetType {
		case "algorithm":
			cp["algorithmProperties"] = map[string]any{"primitive": r.Primitive, "nistQuantumSecurityLevel": r.Level}
		case "protocol":
			cp["protocolProperties"] = map[string]any{"type": "tls"}
		case "related-crypto-material":
			cp["relatedCryptoMaterialProperties"] = map[string]any{"type": "signature"}
		}
		doc.Components = append(doc.Components, map[string]any{
			"type":             "cryptographic-asset",
			"bom-ref":          "crypto/" + r.ID,
			"name":             r.Name,
			"cryptoProperties": cp,
			"properties": []any{
				map[string]any{"name": "kvant-radar:risk", "value": r.Risk},
				map[string]any{"name": "kvant-radar:occurrences", "value": fmt.Sprint(count(a))},
				map[string]any{"name": "kvant-radar:files", "value": fmt.Sprint(len(a.Files))},
				map[string]any{"name": "kvant-radar:fix", "value": r.Fix},
			},
			"evidence": map[string]any{"occurrences": a.Occurrences},
		})
	}
	for _, c := range certs {
		doc.Components = append(doc.Components, map[string]any{
			"type":    "cryptographic-asset",
			"bom-ref": "cert/" + c.SHA256[:16],
			"name":    firstNonEmpty(c.Subject, c.Path),
			"cryptoProperties": map[string]any{
				"assetType": "certificate",
				"certificateProperties": map[string]any{
					"subjectName":           c.Subject,
					"signatureAlgorithmRef": c.SigAlg,
					"notValidAfter":         c.NotAfter.UTC().Format(time.RFC3339),
					"certificateFormat":     "X.509",
				},
			},
			"properties": []any{
				map[string]any{"name": "kvant-radar:risk", "value": RiskBroken},
				map[string]any{"name": "kvant-radar:key", "value": fmt.Sprintf("%s-%d", c.KeyAlg, c.KeyBits)},
			},
			"evidence": map[string]any{"occurrences": []Occurrence{{Location: c.Path, Line: 1}}},
		})
	}
	b, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(b, '\n'), 0o644)
}

func writeMarkdown(path, name string, files int, assets []*Asset, certs []CertAsset) error {
	var sb strings.Builder
	label := map[string]string{
		RiskBroken: "🔴 kvant sindiradi", RiskWeak: "🟠 bugun ham zaif", RiskReview: "🟡 tekshirish kerak",
		RiskSafeLegacy: "🟢 yetarli (Grover)", RiskSafe: "✅ kvantga chidamli",
	}
	fmt.Fprintf(&sb, "# CBOM: %s\n\nSana: %s · skanerlangan fayl: %d · aktiv: %d · sertifikat: %d\n\n",
		name, time.Now().Format("2006-01-02 15:04"), files, len(assets), len(certs))
	sb.WriteString("| Xavf | Aktiv | Uchrash | Fayl | NIST daraja | Nima qilish |\n|---|---|---:|---:|---:|---|\n")
	for _, a := range assets {
		fmt.Fprintf(&sb, "| %s | %s | %d | %d | %d | %s |\n", label[a.Rule.Risk], a.Rule.Name, count(a), len(a.Files), a.Rule.Level, a.Rule.Fix)
	}
	for _, a := range assets {
		if a.Rule.Risk == RiskSafe || a.Rule.Risk == RiskSafeLegacy {
			continue
		}
		fmt.Fprintf(&sb, "\n## %s %s\n\n", label[a.Rule.Risk], a.Rule.Name)
		type kv struct {
			k string
			v int
		}
		var top []kv
		for k, v := range a.Files {
			top = append(top, kv{k, v})
		}
		sort.Slice(top, func(i, j int) bool { return top[i].v > top[j].v || (top[i].v == top[j].v && top[i].k < top[j].k) })
		if len(top) > 15 {
			top = top[:15]
		}
		sb.WriteString("| Fayl | Uchrash |\n|---|---:|\n")
		for _, t := range top {
			fmt.Fprintf(&sb, "| `%s` | %d |\n", t.k, t.v)
		}
		sb.WriteString("\nNamuna:\n\n")
		for i, o := range a.Occurrences {
			if i == 5 {
				break
			}
			fmt.Fprintf(&sb, "- `%s:%d` — `%s`\n", o.Location, o.Line, strings.ReplaceAll(o.Snippet, "`", "'"))
		}
	}
	if len(certs) > 0 {
		sb.WriteString("\n## Sertifikat fayllari\n\n| Fayl | Subject | Kalit | Imzo | Amal qiladi |\n|---|---|---|---|---|\n")
		for _, c := range certs {
			fmt.Fprintf(&sb, "| `%s` | %s | %s-%d | %s | %s |\n", c.Path, c.Subject, c.KeyAlg, c.KeyBits, c.SigAlg, c.NotAfter.Format("2006-01-02"))
		}
	}
	return os.WriteFile(path, []byte(sb.String()), 0o644)
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}
