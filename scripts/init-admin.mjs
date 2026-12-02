#!/usr/bin/env node
/**
 * KODEZ UNLOCK — Initial Administrator CLI Setup Script
 * Usage:
 *   MONGODB_URI="..." SESSION_SECRET="..." node scripts/init-admin.mjs <username> <email> <password>
 */
import { MongoClient } from "mongodb";
import { webcrypto } from "node:crypto";

const subtle = webcrypto.subtle;

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-512" },
    keyMaterial,
    256
  );
  const saltHex = Buffer.from(salt).toString("hex");
  const hashHex = Buffer.from(derived).toString("hex");
  return `pbkdf2_sha512$100000$${saltHex}$${hashHex}`;
}

async function main() {
  const [username, email, password] = process.argv.slice(2);
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || "kodez_unlock";

  if (!uri) {
    console.error("Error: MONGODB_URI environment variable is required.");
    process.exit(1);
  }
  if (!username || !email || !password || password.length < 10) {
    console.error("Usage: node scripts/init-admin.mjs <username> <email> <password (min 10 chars)>");
    process.exit(1);
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db(dbName);
    const admins = db.collection("admins");
    const count = await admins.countDocuments();
    if (count > 0) {
      console.error("Aborted: An administrator account already exists in this database.");
      process.exit(1);
    }

    const now = new Date();
    const passwordHash = await hashPassword(password);
    await admins.insertOne({
      username: username.trim().toLowerCase(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: "superadmin",
      createdAt: now,
      updatedAt: now,
    });

    console.log(`Success! Initial superadmin '${username.toLowerCase()}' created in '${dbName}'.`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
