// Prints a random 32-byte base64 key for BFF_SESSION_KEY. Writes nothing.
import { randomBytes } from "node:crypto";
process.stdout.write(randomBytes(32).toString("base64") + "\n");
