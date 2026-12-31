export interface DeletePasswordRecord {
  salt: string;
  hash: string;
}

export function normalizePassword(password: string): string {
  return password.trim();
}

export function passwordIsSet(record: DeletePasswordRecord | null): boolean {
  return Boolean(record?.salt && record.hash);
}

function hex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...view].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${normalizePassword(password)}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return hex(digest);
}

export async function createPasswordRecord(password: string): Promise<DeletePasswordRecord | null> {
  const normalized = normalizePassword(password);
  if (!normalized) return null;
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = hex(saltBytes);
  return { salt, hash: await hashPassword(normalized, salt) };
}

export async function passwordMatches(
  record: DeletePasswordRecord | null,
  password: string,
): Promise<boolean> {
  if (!passwordIsSet(record) || !record) return false;
  const normalized = normalizePassword(password);
  if (!normalized) return false;
  const hash = await hashPassword(normalized, record.salt);
  return hash === record.hash;
}

export function normalizePasswordRecord(raw: unknown): DeletePasswordRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<DeletePasswordRecord>;
  if (typeof row.salt !== "string" || typeof row.hash !== "string") return null;
  if (!row.salt || !row.hash) return null;
  return { salt: row.salt, hash: row.hash };
}

export async function deleteSavedMatchIfPasswordOk<T extends { id: string }>(
  matches: T[],
  id: string,
  record: DeletePasswordRecord | null,
  password: string,
): Promise<{ deleted: boolean; matches: T[] }> {
  if (!(await passwordMatches(record, password))) {
    return { deleted: false, matches };
  }
  return { deleted: true, matches: matches.filter((item) => item.id !== id) };
}
