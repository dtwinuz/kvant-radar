// Post-quantum archive seal for long-lived signed documents (e-invoices).
// The seal is a detached ML-DSA-65 (FIPS 204) signature over the SHA-512 digest
// of the document bytes. It does not replace the existing PKCS#7 / E-IMZO
// signature: it is added next to it, so the archive keeps a proof of integrity
// that a quantum computer cannot forge.
//
// Written in C# 7.3 syntax on purpose: the file compiles unchanged on
// .NET Framework 4.6.1 (BouncyCastle.Cryptography ships a net461 build).
using System;
using System.Security.Cryptography;
using System.Text;
using Org.BouncyCastle.Crypto.Parameters;
using Org.BouncyCastle.Crypto.Signers;
using Org.BouncyCastle.Security;

namespace KvantRadar.PqSeal
{
    public sealed class SealKey
    {
        public string Alg { get; set; }
        public string Seed { get; set; }
        public string Pub { get; set; }
    }

    public sealed class Seal
    {
        public int V { get; set; }
        public string Alg { get; set; }
        public string Hash { get; set; }
        public string Digest { get; set; }
        public string SealedAt { get; set; }
        public string DocName { get; set; }
        public string Pub { get; set; }
        public string Sig { get; set; }
    }

    public sealed class VerifyResult
    {
        public bool Ok { get; set; }
        public string Reason { get; set; }
    }

    public static class PqSealCore
    {
        public const string Algorithm = "ML-DSA-65";
        public const string HashAlgorithm = "SHA-512";
        private static readonly MLDsaParameters Params = MLDsaParameters.ml_dsa_65;

        public static SealKey GenerateKey()
        {
            var seed = new byte[32];
            new SecureRandom().NextBytes(seed);
            return KeyFromSeed(seed);
        }

        public static SealKey KeyFromSeed(byte[] seed)
        {
            var priv = MLDsaPrivateKeyParameters.FromSeed(Params, seed);
            return new SealKey
            {
                Alg = Algorithm,
                Seed = Convert.ToBase64String(seed),
                Pub = Convert.ToBase64String(priv.GetPublicKeyEncoded())
            };
        }

        public static Seal Create(byte[] document, string docName, SealKey key, DateTime utcNow)
        {
            var priv = MLDsaPrivateKeyParameters.FromSeed(Params, Convert.FromBase64String(key.Seed));
            var seal = new Seal
            {
                V = 1,
                Alg = Algorithm,
                Hash = HashAlgorithm,
                Digest = Digest(document),
                SealedAt = utcNow.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ"),
                DocName = docName ?? "",
                Pub = Convert.ToBase64String(priv.GetPublicKeyEncoded())
            };
            var msg = Message(seal);
            var signer = new MLDsaSigner(Params, false);
            signer.Init(true, new ParametersWithRandom(priv, new SecureRandom()));
            signer.BlockUpdate(msg, 0, msg.Length);
            seal.Sig = Convert.ToBase64String(signer.GenerateSignature());
            return seal;
        }

        public static VerifyResult Verify(byte[] document, Seal seal, string trustedPub)
        {
            if (seal == null || seal.V != 1 || seal.Alg != Algorithm || seal.Hash != HashAlgorithm)
                return Fail("unsupported seal format");
            if (!string.IsNullOrEmpty(trustedPub) && trustedPub != seal.Pub)
                return Fail("public key is not the trusted archive key");
            if (Digest(document) != seal.Digest)
                return Fail("document digest does not match: the document was changed");
            byte[] pub, sig;
            try
            {
                pub = Convert.FromBase64String(seal.Pub);
                sig = Convert.FromBase64String(seal.Sig);
            }
            catch (FormatException)
            {
                return Fail("malformed base64");
            }
            var msg = Message(seal);
            var verifier = new MLDsaSigner(Params, false);
            verifier.Init(false, MLDsaPublicKeyParameters.FromEncoding(Params, pub));
            verifier.BlockUpdate(msg, 0, msg.Length);
            return verifier.VerifySignature(sig)
                ? new VerifyResult { Ok = true, Reason = "valid ML-DSA-65 seal" }
                : Fail("signature is invalid: the seal was changed");
        }

        public static string Digest(byte[] document)
        {
            using (var sha = SHA512.Create())
                return Convert.ToBase64String(sha.ComputeHash(document));
        }

        // Signed bytes. Must stay identical in every implementation (web/src/seal.js).
        public static byte[] Message(Seal s)
        {
            return Encoding.UTF8.GetBytes("pqseal/v1\n" + s.Alg + "\n" + s.Hash + "\n" + s.Digest + "\n" + s.SealedAt + "\n" + s.DocName);
        }

        private static VerifyResult Fail(string reason)
        {
            return new VerifyResult { Ok = false, Reason = reason };
        }
    }
}
