// Do not pass credentials on the command line or echo them to the terminal.
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

async function credentials() {
  if (!process.stdin.isTTY) return readFileSync(0, "utf8").split(/\r?\n/);
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
  const ask = (prompt) => {
    process.stdout.write(prompt);
    return rl.question("");
  };
  try {
    const user = await ask("ชื่อผู้ใช้ (ซ่อนขณะพิมพ์) ");
    const pass = await ask("\nรหัสผ่าน ");
    if (await ask("\nรหัสผ่านอีกครั้ง ") !== pass) throw new Error("รหัสผ่านไม่ตรงกัน");
    return [user, pass];
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}

const [username, password] = await credentials();
if (!username?.trim() || Buffer.byteLength(username) > 128 || !password || Buffer.byteLength(password) > 256) {
  throw new Error("ตรวจชื่อผู้ใช้และรหัสผ่านอีกครั้ง");
}
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(JSON.stringify([username, password]), salt, 64).toString("hex");
const file = new URL("../.env.local", import.meta.url);
let content = "";
try { content = readFileSync(file, "utf8"); } catch (err) { if (err.code !== "ENOENT") throw err; }
function set(key, value) {
  const pattern = new RegExp("^" + key + "=.*$", "gm");
  if (pattern.test(content)) content = content.replace(pattern, key + "=" + value);
  else content = content.trimEnd() + "\n" + key + "=" + value + "\n";
}
set("SIMULATION_PASSWORD_HASH", "scrypt-v2:" + salt + ":" + hash);
set("SIMULATION_SESSION_SECRET", randomBytes(32).toString("hex"));
const tmp = new URL("../.env.local." + randomBytes(8).toString("hex"), import.meta.url);
writeFileSync(tmp, content, { mode: 0o600, flag: "wx" });
renameSync(tmp, file);
console.log("ตั้งบัญชีใน .env.local แล้ว เริ่มเซิร์ฟเวอร์ใหม่เพื่อใช้ค่าชุดนี้");
