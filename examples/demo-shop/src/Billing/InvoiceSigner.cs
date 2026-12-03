// Demo input for the cbom scanner. Not real code.
using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.Pkcs;
using System.Security.Cryptography.X509Certificates;

namespace DemoShop.Billing
{
    public class InvoiceSigner
    {
        public InvoiceSigner()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11;
        }

        public byte[] SignDetached(byte[] invoiceXml, X509Certificate2 cert)
        {
            var cms = new SignedCms(new ContentInfo(invoiceXml), detached: true);
            cms.ComputeSignature(new CmsSigner(cert));
            return cms.Encode();
        }

        public byte[] SignApiRequest(byte[] body, RSA key)
        {
            return key.SignData(body, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        }

        public bool VerifyPartnerWebhook(byte[] body, byte[] sig, ECDsa partnerKey)
        {
            return partnerKey.VerifyData(body, sig, HashAlgorithmName.SHA256);
        }

        public byte[] EncryptArchive(byte[] data, byte[] key, byte[] iv)
        {
            using (var des = new TripleDESCryptoServiceProvider { Key = key, IV = iv })
            using (var enc = des.CreateEncryptor())
                return enc.TransformFinalBlock(data, 0, data.Length);
        }

        public byte[] EncryptBackup(byte[] data, byte[] key, byte[] nonce, byte[] tag)
        {
            var output = new byte[data.Length];
            using (var aes = new AesGcm(key))
                aes.Encrypt(nonce, data, output, tag);
            return output;
        }
    }
}
