// Demo input for the cbom scanner: a typical legacy .NET shop backend.
// Intentionally contains the patterns a CBOM should surface. Not real code.
using System.Security.Cryptography;
using System.Text;

namespace DemoShop.Auth
{
    public static class PasswordHasher
    {
        public static byte[] LegacyHash(string password)
        {
            using (var md5 = MD5.Create())
                return md5.ComputeHash(Encoding.UTF8.GetBytes(password));
        }

        public static byte[] Hash(string password, byte[] salt)
        {
            using (var kdf = new Rfc2898DeriveBytes(password, salt, 10000, HashAlgorithmName.SHA256))
                return kdf.GetBytes(32);
        }
    }
}
