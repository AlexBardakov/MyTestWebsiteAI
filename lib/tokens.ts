// lib/tokens.ts
import crypto from "crypto";

function b64u(input: Buffer | string) {
  const s = (input instanceof Buffer ? input : Buffer.from(String(input), "utf8"))
    .toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return s;
}
function b64uJson(obj: any) {
  return b64u(Buffer.from(JSON.stringify(obj), "utf8"));
}
function hmac(data: string, secret: string) {
  return b64u(crypto.createHmac("sha256", secret).update(data, "utf8").digest());
}

// Простейший токен: base64url(payload).base64url(hmac)
export function makeResetToken(payload: { uid: string; exp: number }) {
  const secret = process.env.PASSWORD_RESET_SECRET || "dev_secret_change_me";
  const p = b64uJson(payload);
  const sig = hmac(p, secret);
  return `${p}.${sig}`;
}

export function verifyResetToken(token: string): { uid: string; exp: number } | null {
  try {
    const secret = process.env.PASSWORD_RESET_SECRET || "dev_secret_change_me";
    const [p, sig] = token.split(".");
    if (!p || !sig) return null;
    const expect = hmac(p, secret);
    if (expect !== sig) return null;
    const json = Buffer.from(p.replace(/-/g, "+").replace(/_/g, "/") + "==".slice((p.length + 3) % 4), "base64").toString("utf8");
    const payload = JSON.parse(json);
    if (!payload?.uid || !payload?.exp) return null;
    if (Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}
