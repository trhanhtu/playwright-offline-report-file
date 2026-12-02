// A tiny, pure-JS SHA1 implementation for offline use without crypto.subtle
export function calculateSha1(message: string): string {
  function f(s: number, x: number, y: number, z: number) {
    switch (s) {
      case 0: return (x & y) ^ (~x & z);
      case 1: return x ^ y ^ z;
      case 2: return (x & y) ^ (x & z) ^ (y & z);
      case 3: return x ^ y ^ z;
    }
    return 0;
  }

  function ROTL(x: number, n: number) {
    return (x << n) | (x >>> (32 - n));
  }

  const K = [0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xca62c1d6];

  message += String.fromCharCode(0x80);
  const l = message.length / 4 + 2;
  const N = Math.ceil(l / 16);
  const M = new Array(N);

  for (let i = 0; i < N; i++) {
    M[i] = new Array(16);
    for (let j = 0; j < 16; j++) {
      M[i][j] = (message.charCodeAt(i * 64 + j * 4) << 24) |
                (message.charCodeAt(i * 64 + j * 4 + 1) << 16) |
                (message.charCodeAt(i * 64 + j * 4 + 2) << 8) |
                (message.charCodeAt(i * 64 + j * 4 + 3));
    }
  }
  M[N - 1][14] = ((message.length - 1) * 8) / Math.pow(2, 32);
  M[N - 1][14] = Math.floor(M[N - 1][14]);
  M[N - 1][15] = ((message.length - 1) * 8) & 0xffffffff;

  let H0 = 0x67452301;
  let H1 = 0xefcdab89;
  let H2 = 0x98badcfe;
  let H3 = 0x10325476;
  let H4 = 0xc3d2e1f0;

  const W = new Array(80);
  for (let i = 0; i < N; i++) {
    for (let t = 0; t < 16; t++) W[t] = M[i][t];
    for (let t = 16; t < 80; t++) W[t] = ROTL(W[t - 3] ^ W[t - 8] ^ W[t - 14] ^ W[t - 16], 1);

    let a = H0, b = H1, c = H2, d = H3, e = H4;

    for (let t = 0; t < 80; t++) {
      const s = Math.floor(t / 20);
      const T = (ROTL(a, 5) + f(s, b, c, d) + e + K[s] + W[t]) >>> 0;
      e = d;
      d = c;
      c = ROTL(b, 30) >>> 0;
      b = a;
      a = T;
    }

    H0 = (H0 + a) >>> 0;
    H1 = (H1 + b) >>> 0;
    H2 = (H2 + c) >>> 0;
    H3 = (H3 + d) >>> 0;
    H4 = (H4 + e) >>> 0;
  }

  function toHex(n: number) {
    let str = n.toString(16);
    while (str.length < 8) str = "0" + str;
    return str;
  }

  return toHex(H0) + toHex(H1) + toHex(H2) + toHex(H3) + toHex(H4);
}
