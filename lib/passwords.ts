// lib/passwords.ts
import bcrypt from "bcryptjs";

export async function hashPassword(plain: string) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plain, salt);
}

// На будущее, если понадобится сравнение
export async function comparePassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}
