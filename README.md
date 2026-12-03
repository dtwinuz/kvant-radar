# Kvant Radar UZ

O'zbekiston internetining post-kvant kriptografiyaga tayyorligini o'lchaydigan, tushuntiradigan va tuzatishga yordam beradigan ochiq vositalar to'plami.

**Jonli sayt: https://pqc.dtwin.uz**

Deploy: `bash deploy/deploy.sh` (faqat toza `origin/main`; `/opt/kvant-radar-site` → `kvant-radar-site:80`, edge: dtwinuz/dtwin `deploy/Caddyfile`).

2026-12-02 da AQSh hukumatining uchta idorasi (ONCD, NSA, CISA) va sakkizta kompaniya (Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI, Oracle) NIST post-kvant algoritmlariga iloji boricha tez o'tishga chaqirdi. Bu loyiha shu chaqiriqni mahalliy amaliyotga aylantiradi.

| Qism | Nima qiladi | Til |
|---|---|---|
| [`scanner/`](scanner) | Ochiq saytlarga bitta TLS ulanish: hybrid `X25519MLKEM768` bormi, TLS versiyasi, sertifikat kaliti → baho 0–100 | Go 1.24+ |
| [`cbom/`](cbom) | Manba kodni skanerlab CycloneDX 1.6 **Cryptographic BOM** chiqaradi: qaysi algoritm qayerda, kvantga chidamlimi, nima bilan almashtirish | Go |
| [`pqseal/`](pqseal) | E-hujjatlar uchun **post-kvant arxiv muhri** (ML-DSA-65, FIPS 204) — mavjud PKCS#7/E-IMZO imzosi yoniga qo'shiladi | .NET 10, .NET Framework 4.6.1 bilan ham |
| [`web/`](web) | 3D radar, Q-Day simulyatori, Mosca kalkulyatori, brauzerda ML-DSA muhri va ML-KEM, CBOM ko'ruvchi, server retseptlari | Vite, three.js, GSAP, noble |

## Tez boshlash

```bash
# 1. Saytlarni o'lchash (targets.json: [{"host":"example.uz","sector":"bank"}])
cd scanner
go run . -targets targets.json -out scan.json -public ../web/public/data/radar.json
# avvalgi skandan ommaviy faylni qayta yasash (tarmoqqa chiqmaydi)
go run . -from scan.json -public ../web/public/data/radar.json

# 2. Loyihangiz uchun CBOM
cd ../cbom
go run . -root /path/to/repo -out cbom.json -md cbom.md

# 3. Arxiv muhri
cd ../pqseal
dotnet run -- selftest
dotnet run -- keygen archive-key.json
dotnet run -- seal invoice.xml archive-key.json
dotnet run -- verify invoice.xml invoice.xml.pqseal.json

# 4. Sayt
cd ../web
npm ci && npm run build      # dist/ — statik, istalgan serverga
npm run dev
```

## Muhr formati (`pqseal/v1`)

```json
{
  "v": 1,
  "alg": "ML-DSA-65",
  "hash": "SHA-512",
  "digest": "<base64 SHA-512(hujjat baytlari)>",
  "sealed_at": "2026-12-03T10:00:00Z",
  "doc_name": "invoice.xml",
  "pub": "<base64, 1952 B>",
  "sig": "<base64, 3309 B>"
}
```

Imzolanadigan baytlar: `UTF-8("pqseal/v1\n" + alg + "\n" + hash + "\n" + digest + "\n" + sealed_at + "\n" + doc_name)`, ML-DSA kontekst bo'sh.
Kalit = FIPS 204 32 baytlik seed: .NET (BouncyCastle) va brauzer (noble) bitta seed'dan bir xil kalit juftligini oladi.

Moslik testi (brauzer kodi ↔ .NET CLI, ikki tomonga):

```bash
cd pqseal && dotnet build -c Release
cd ../web && node scripts/crosscheck.mjs ../pqseal/PqSeal.csproj
# PASS  JS seal -> .NET verify
# PASS  same seed -> same public key
# PASS  .NET seal -> JS verify
# PASS  JS rejects changed document
# PASS  .NET rejects changed document
```

`.NET Framework 4.6.1` mosligi: `dotnet build pqseal/netfx-check/NetFxCheck.csproj` — `PqSealCore.cs` C# 7.3 da o'zgarishsiz kompilyatsiya bo'ladi.

## Metod va odob

- Har saytga 443-portda bitta oddiy TLS ulanish (brauzer qiladigan ish), TLS 1.3 da klassik guruh tanlansa yana bitta faqat-PQ sinov. Zaiflik qidirilmaydi, yuklama berilmaydi (`-workers` bilan cheklangan).
- Ommaviy fayl (`-public`) xost nomlarini o'z ichiga olmaydi: faqat sektor yig'indisi va anonim nuqtalar (`{s: ball, c: sinf}`).
- Bitta tarmoqdan bitta o'lchov — CDN va geografiya natijaga ta'sir qilishi mumkin.

| Mezon | Ball |
|---|---:|
| Hybrid PQ kalit almashinuvi tanlangan / qo'llanadi, lekin standart emas | 50 / 40 |
| TLS 1.3 / TLS 1.2 | 20 / 8 |
| Sertifikat: PQ / ECDSA, Ed25519, RSA ≥ 3072 / RSA 2048 | 15 / 12 / 8 |
| SHA-1/MD5 imzosiz sertifikat | 5 |
| Ishonchli zanjir | 10 |

A ≥ 85 · B ≥ 70 · C ≥ 50 · D ≥ 35 · F < 35

## CBOM xavf sinflari

| Sinf | Misollar | Ma'nosi |
|---|---|---|
| `quantum-broken` | RSA, ECDSA/ECDH, DH, DSA | Shor algoritmi sindiradi |
| `classically-weak` | MD5, SHA-1, DES/3DES, RC4, TLS < 1.2 | Bugun ham xavfli |
| `review` | E-IMZO, PKCS#7, X.509, TLS 1.2, PBKDF2 | Parametr yoki tashqi tomonga bog'liq |
| `grover-reduced` | AES-128, SHA-256, TLS 1.3 | Yetarli, zaxira kamaygan |
| `quantum-safe` | AES-256, SHA-384+, ML-KEM, ML-DSA, SLH-DSA | Kvantga chidamli |

## Manbalar

- [Joint statement on transition to post-quantum cryptography](https://openai.com/index/joint-statement-post-quantum-cryptography/) (2026-12-02)
- [The Record: ONCD, NSA, CISA](https://therecord.media/cisa-oncd-nsa-cryptography-warnings-quantum-resistance-guidance)
- [EU coordinated implementation roadmap](https://digital-strategy.ec.europa.eu/en/library/coordinated-implementation-roadmap-transition-post-quantum-cryptography)
- [NIST FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) · [FIPS 205](https://csrc.nist.gov/pubs/fips/205/final)
- [CycloneDX CBOM](https://cyclonedx.org/capabilities/cbom/)
