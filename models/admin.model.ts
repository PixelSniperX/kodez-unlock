import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import type { AdminDocument, AdminPublic } from "@/types";

export function toAdminPublic(doc: AdminDocument): AdminPublic {
  return {
    id: doc._id!.toString(),
    username: doc.username,
    email: doc.email,
    role: doc.role,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function countAdmins(): Promise<number> {
  const db = await getDb();
  return db.collection<AdminDocument>("admins").countDocuments();
}

export async function findAdminByIdentifier(identifier: string): Promise<AdminDocument | null> {
  const db = await getDb();
  const normalized = identifier.trim().toLowerCase();
  return db.collection<AdminDocument>("admins").findOne({
    $or: [{ username: normalized }, { email: normalized }],
  });
}

export async function findAdminById(id: string): Promise<AdminDocument | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  return db.collection<AdminDocument>("admins").findOne({ _id: new ObjectId(id) });
}

export async function createInitialAdmin(input: {
  username: string;
  email: string;
  password: string;
}): Promise<AdminPublic> {
  const db = await getDb();
  const col = db.collection<AdminDocument>("admins");

  const existingCount = await col.countDocuments();
  if (existingCount > 0) {
    throw new Error("INITIAL_ADMIN_EXISTS");
  }

  const now = new Date();
  const passwordHash = await hashPassword(input.password);

  const doc: AdminDocument = {
    username: input.username.trim().toLowerCase(),
    email: input.email.trim().toLowerCase(),
    passwordHash,
    role: "superadmin",
    createdAt: now,
    updatedAt: now,
  };

  const result = await col.insertOne(doc);
  doc._id = result.insertedId;
  return toAdminPublic(doc);
}

export async function updateAdminPassword(
  adminId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await findAdminById(adminId);
  if (!admin) {
    return { ok: false, error: "Administrator account not found" };
  }

  const validCurrent = await verifyPassword(currentPassword, admin.passwordHash);
  if (!validCurrent) {
    return { ok: false, error: "Current password is incorrect" };
  }

  const newHash = await hashPassword(newPassword);
  const db = await getDb();
  await db.collection<AdminDocument>("admins").updateOne(
    { _id: admin._id },
    { $set: { passwordHash: newHash, updatedAt: new Date() } }
  );

  return { ok: true };
}
