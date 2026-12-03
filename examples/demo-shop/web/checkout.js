// Demo input for the cbom scanner. Not real code.
export async function signCart(cart, privateKey) {
  const data = new TextEncoder().encode(JSON.stringify(cart));
  return crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, data);
}

export function cacheKey(url) {
  // legacy CDN cache key
  return sha1(url);
}
