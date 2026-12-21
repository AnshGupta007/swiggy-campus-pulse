import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CAMPUS_PULSE_OPENAPI } from "../openapi.js";

const currentDir = dirname(fileURLToPath(import.meta.url));
const targetPath = resolve(currentDir, "../..", "openapi.json");
writeFileSync(targetPath, `${JSON.stringify(CAMPUS_PULSE_OPENAPI, null, 2)}\n`, "utf8");
console.log(`Emitted OpenAPI 3.1 contract to ${targetPath}`);
