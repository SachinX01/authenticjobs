import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import { openStore } from "./store.mjs";
const action = process.argv[2];
if (action === "init") {
  const password = randomBytes(24).toString("base64url");
  console.log(
    "Save this moderator password in your password manager:",
    password,
  );
  console.log("Private server settings:");
  console.log(
    "COMMUNITY_PASSWORD_HASH=" +
      (await argon2.hash(password, { type: argon2.argon2id })),
  );
  for (const name of ["HMAC", "ENCRYPTION"])
    console.log("COMMUNITY_" + name + "=" + randomBytes(32).toString("hex"));
} else if (["migrate", "cleanup"].includes(action)) {
  try {
    const store = openStore(process.env);
    if (action === "cleanup") store.cleanup();
    store.close();
    console.log("Community " + action + " complete");
  } catch {
    console.error(
      "Check database permissions, migration version and settings.",
    );
    process.exitCode = 1;
  }
} else throw Error("Expected init, migrate or cleanup");
