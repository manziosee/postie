import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { Refused, type PostOffice } from "./postoffice.ts";
import { ROLES, type Role } from "./types.ts";

const SESSION_DAYS = 30;
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export interface User { id: string; email: string; name: string; role: Role; password: string; mailbox_id: string }

const hash = (password: string, salt: Buffer) =>
  new Promise<Buffer>((done, fail) => scrypt(password.normalize("NFKC"), salt, 32, COST, (error, key) => (error ? fail(error) : done(key))));
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

const protect = async (password: string) => { const salt = randomBytes(16); return `${salt.toString("base64")}.${(await hash(password, salt)).toString("base64")}`; };
async function matches(password: string, stored: string) {
  const [salt = "", key = ""] = stored.split(".");
  return timingSafeEqual(await hash(password, Buffer.from(salt, "base64")), Buffer.from(key, "base64"));
}
// Checked when the address is unknown, so both answers take the same time.
const nobody = protect(randomUUID());

export const cleanEmail = (value: unknown) => {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 200 || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email)) throw new Refused("Please enter a full email address.");
  return email;
};
const cleanName = (value: unknown) => {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 60) throw new Refused("Please enter your name, up to 60 letters.");
  return name;
};
const cleanRole = (value: unknown): Role => {
  if (!ROLES.includes(value as Role)) throw new Refused("Please choose what Postie should look out for.");
  return value as Role;
};

/** People with their own post office. Passwords are stored only as a salted scrypt hash, and session tokens only as a digest. */
export class Accounts {
  constructor(private readonly office: PostOffice) {}
  private get db() { return this.office.db; }

  async register(given: { email?: unknown; password?: unknown; name?: unknown; role?: unknown }) {
    const email = cleanEmail(given.email), name = cleanName(given.name), role = cleanRole(given.role), password = given.password;
    if (typeof password !== "string" || password.length < 10 || password.length > 200) throw new Refused("Use a password of at least 10 characters.");
    const stored = await protect(password);
    if (this.db.get("SELECT 1 FROM users WHERE email = ?", email)) throw new Refused("There is already an account with this email. Try logging in.");
    const box = this.office.createMailbox(randomUUID(), false), id = randomUUID();
    this.db.run("INSERT INTO users (id, email, name, role, password, mailbox_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id, email, name, role, stored, box.id, Date.now());
    return this.open(id);
  }

  async login(given: { email?: unknown; password?: unknown }) {
    const user = this.db.get<User>("SELECT * FROM users WHERE email = ?", cleanEmail(given.email));
    const right = await matches(typeof given.password === "string" ? given.password.slice(0, 200) : "", user?.password ?? (await nobody));
    if (!user || !right) throw new Refused("That email and password don't match.");
    return this.open(user.id);
  }

  private open(userId: string) {
    const token = newToken();
    this.db.run("DELETE FROM sessions WHERE expires_at < ?", Date.now());
    this.db.run("INSERT INTO sessions VALUES (?, ?, ?)", digest(token), userId, Date.now() + SESSION_DAYS * 86_400_000);
    return { token, maxAge: SESSION_DAYS * 86_400 };
  }

  who(token: string | undefined) {
    return token ? this.db.get<User>("SELECT u.* FROM users u JOIN sessions s ON s.user_id = u.id WHERE s.token = ? AND s.expires_at > ?", digest(token), Date.now()) : undefined;
  }

  logout(token: string | undefined) {
    if (token) this.db.run("DELETE FROM sessions WHERE token = ?", digest(token));
  }

  /** A token for a new password, or nothing when nobody has this address. The caller must not tell which. */
  startReset(email: unknown): { token: string; email: string; name: string } | null {
    const user = this.db.get<User>("SELECT * FROM users WHERE email = ?", cleanEmail(email));
    if (!user) return null;
    const token = newToken();
    this.db.run("INSERT OR REPLACE INTO resets VALUES (?, ?, ?)", digest(token), user.id, Date.now() + 3_600_000);
    return { token, email: user.email, name: user.name };
  }

  /** Works once. Everyone who was logged in has to log in again. */
  async finishReset(given: { token?: unknown; password?: unknown }) {
    const { password } = given, token = typeof given.token === "string" ? digest(given.token) : "";
    if (typeof password !== "string" || password.length < 10 || password.length > 200) throw new Refused("Use a password of at least 10 characters.");
    const stored = await protect(password), row = this.db.get<{ user_id: string; expires_at: number }>("SELECT * FROM resets WHERE token = ?", token);
    if (!row || row.expires_at < Date.now() || !this.db.run("DELETE FROM resets WHERE token = ?", token).changes) throw new Refused("This link has been used or is too old. Please ask for a new one.");
    this.db.run("UPDATE users SET password = ? WHERE id = ?", stored, row.user_id);
    this.db.run("DELETE FROM sessions WHERE user_id = ?", row.user_id);
    return this.open(row.user_id);
  }

  update(user: User, given: { name?: unknown; role?: unknown }) {
    this.db.run("UPDATE users SET name = ?, role = ? WHERE id = ?", cleanName(given.name), cleanRole(given.role), user.id);
  }

  async remove(user: User, password: unknown) {
    if (typeof password !== "string" || !(await matches(password.slice(0, 200), user.password))) throw new Refused("That password isn't right, so nothing was deleted.");
    this.office.deleteMailbox(user.mailbox_id); // the account, sessions and letters go with it
  }
}
