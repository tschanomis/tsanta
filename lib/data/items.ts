import "server-only";

import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { database } from "@/lib/db";

export type ListItem = { id: string; title: string; description: string | null; url: string[]; is_section: boolean; reserved_by: string | null; reserved_name: string | null };

const itemOrder = "items.position ASC NULLS FIRST, items.created_at DESC, items.id";

export async function getUserItems(userId: string): Promise<ListItem[]> {
  await requireUser();
  const result = await database().query<ListItem>(
    `SELECT items.id, items.title, items.description, items.url, items.reserved_by,
     (items.description IS NULL AND cardinality(items.url) = 0) AS is_section,
     CASE WHEN users.id IS NOT NULL THEN COALESCE(NULLIF(trim(users.name), ''), 'Nom non renseigné') END AS reserved_name
     FROM items LEFT JOIN users ON users.id = items.reserved_by
     WHERE items.user_id = $1 ORDER BY ${itemOrder}`,
    [userId],
  );
  return result.rows;
}

export async function moveOwnItem(sourceId: string, targetId: string) {
  const user = await requireUser();
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE", [user.id]);
    const { rows } = await client.query<{ id: string }>(
      `SELECT id FROM items WHERE user_id = $1 ORDER BY ${itemOrder} FOR UPDATE`,
      [user.id],
    );
    const ids = rows.map(({ id }) => id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) {
      await client.query("ROLLBACK");
      return null;
    }
    ids.splice(from, 1);
    ids.splice(to, 0, sourceId);
    await client.query(
      `UPDATE items SET position = ordered.position
       FROM unnest($1::uuid[]) WITH ORDINALITY AS ordered(id, position)
       WHERE items.user_id = $2 AND items.id = ordered.id`,
      [ids, user.id],
    );
    await client.query("COMMIT");
    return user.id;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createOwnItem(title: string, description: string | null, url: string[]) {
  const user = await requireUser();
  await database().query(
    "INSERT INTO items (id, user_id, title, description, url) VALUES ($1, $2, $3, $4, $5)",
    [randomUUID(), user.id, title, description, url],
  );
  return user.id;
}

export async function updateOwnItem(id: string, description: string | null, url: string[], title: string | null) {
  const user = await requireUser();
  const result = await database().query<{ title: string; is_section: boolean }>(
    "UPDATE items SET description = $1, url = $2, title = COALESCE($5, title) WHERE id = $3 AND user_id = $4 RETURNING title, (description IS NULL AND cardinality(url) = 0) AS is_section",
    [description, url, id, user.id, title],
  );
  return result.rows[0] ?? null;
}

export async function deleteOwnItem(id: string) {
  const user = await requireUser();
  const result = await database().query<{ title: string; is_section: boolean }>(
    "DELETE FROM items WHERE id = $1 AND user_id = $2 RETURNING title, (description IS NULL AND cardinality(url) = 0) AS is_section",
    [id, user.id],
  );
  return result.rows[0] ?? null;
}

export async function setItemReservation(id: string, checked: boolean) {
  const user = await requireUser();
  const result = await database().query<{ user_id: string; title: string; owner_name: string }>(
    `UPDATE items SET reserved_by = CASE WHEN $3::boolean THEN $2::uuid ELSE NULL END
     FROM users AS owner
     WHERE items.id = $1 AND items.user_id <> $2 AND owner.id = items.user_id
       AND (description IS NOT NULL OR cardinality(url) > 0)
       AND (reserved_by = $2 OR ($3::boolean AND reserved_by IS NULL))
     RETURNING items.user_id, items.title,
       COALESCE(NULLIF(trim(owner.name), ''), 'Nom non renseigné') AS owner_name`,
    [id, user.id, checked],
  );
  return result.rows[0] ?? null;
}
