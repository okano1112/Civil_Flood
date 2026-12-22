import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backup = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(
  fs.readFileSync(path.join(backup, "manifest.json"), "utf8")
);

for (const entry of manifest) {
  const destination = path.join(root, entry.relative);
  if (entry.existed) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(
      path.join(backup, entry.relative + ".bak"),
      destination
    );
  } else {
    fs.rmSync(destination, { force: true });
  }
}

console.log("คืนไฟล์กลับเป็นสถานะก่อนติดตั้งแล้ว");
