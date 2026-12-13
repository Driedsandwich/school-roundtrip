import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { loadFeed } from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));

/** test/fixtures/<name>/ の txt を zip にまとめた bytes */
export function fixtureZip(name = "mini"): Uint8Array {
  const dir = join(here, "fixtures", name);
  const files: Record<string, Uint8Array> = {};
  for (const f of readdirSync(dir)) files[f] = new Uint8Array(readFileSync(join(dir, f)));
  return zipSync(files);
}

export function miniFeed() {
  return loadFeed(fixtureZip("mini"));
}
