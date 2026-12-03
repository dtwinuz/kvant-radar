using System.Text.Json;
using KvantRadar.PqSeal;

var json = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower, WriteIndented = true };

int Usage()
{
    Console.Error.WriteLine("""
        pqseal — post-kvant arxiv muhri (ML-DSA-65, FIPS 204)

          pqseal keygen <key.json>
          pqseal seal   <document> <key.json> [seal.json]
          pqseal verify <document> <seal.json> [trusted-pub-base64]
          pqseal selftest
        """);
    return 2;
}

T Load<T>(string path) => JsonSerializer.Deserialize<T>(File.ReadAllText(path), json)!;
void Save(string path, object v) => File.WriteAllText(path, JsonSerializer.Serialize(v, json) + "\n");

int Report(VerifyResult r)
{
    Console.WriteLine((r.Ok ? "OK    " : "FAIL  ") + r.Reason);
    return r.Ok ? 0 : 1;
}

if (args.Length == 0) return Usage();

switch (args[0])
{
    case "keygen" when args.Length == 2:
        Save(args[1], PqSealCore.GenerateKey());
        Console.WriteLine($"key written: {args[1]} (keep the seed secret; publish only 'pub')");
        return 0;

    case "seal" when args.Length is 3 or 4:
    {
        var doc = File.ReadAllBytes(args[1]);
        var seal = PqSealCore.Create(doc, Path.GetFileName(args[1]), Load<SealKey>(args[2]), DateTime.UtcNow);
        var outPath = args.Length == 4 ? args[3] : args[1] + ".pqseal.json";
        Save(outPath, seal);
        Console.WriteLine($"sealed: {outPath} (signature {Convert.FromBase64String(seal.Sig).Length} B, public key {Convert.FromBase64String(seal.Pub).Length} B)");
        return 0;
    }

    case "verify" when args.Length is 3 or 4:
        return Report(PqSealCore.Verify(File.ReadAllBytes(args[1]), Load<Seal>(args[2]), args.Length == 4 ? args[3] : null!));

    case "selftest":
    {
        var key = PqSealCore.GenerateKey();
        var again = PqSealCore.KeyFromSeed(Convert.FromBase64String(key.Seed));
        var doc = "{\"invoice\":\"0001\",\"total\":\"1250000.00\",\"currency\":\"UZS\"}"u8.ToArray();
        var seal = PqSealCore.Create(doc, "invoice-0001.json", key, DateTime.UtcNow);
        var tampered = (byte[])doc.Clone();
        tampered[^5] = (byte)'9';
        var forged = JsonSerializer.Deserialize<Seal>(JsonSerializer.Serialize(seal, json), json)!;
        forged.SealedAt = "2020-01-01T00:00:00Z";
        var checks = new (string Name, bool Pass)[]
        {
            ("seed -> same public key", again.Pub == key.Pub),
            ("valid seal verifies", PqSealCore.Verify(doc, seal, key.Pub).Ok),
            ("changed document is rejected", !PqSealCore.Verify(tampered, seal, null!).Ok),
            ("changed seal date is rejected", !PqSealCore.Verify(doc, forged, null!).Ok),
            ("foreign key is rejected", !PqSealCore.Verify(doc, seal, PqSealCore.GenerateKey().Pub).Ok),
        };
        foreach (var c in checks) Console.WriteLine((c.Pass ? "PASS  " : "FAIL  ") + c.Name);
        return checks.All(c => c.Pass) ? 0 : 1;
    }

    default:
        return Usage();
}
