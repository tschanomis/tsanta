import "server-only";
import { randomUUID } from "node:crypto";

export type ItemNotification = {
  action: "added" | "edited" | "deleted" | "reserved" | "released";
  actor: string;
  title: string;
  ownerName?: string;
  isSection?: boolean;
};

type DeliveredNotification = ItemNotification & { ownerId: string };

type Subscription = {
  viewerId: string;
  send: (notification: DeliveredNotification, id: string) => void;
};
type Entry = { id: string; ownerId: string; actorId: string; notification: ItemNotification };
const runtime = globalThis as typeof globalThis & {
  santaItemNotifications?: { subscriptions: Set<Subscription>; recent: Entry[] };
};
const { subscriptions, recent } = (runtime.santaItemNotifications ??= {
  subscriptions: new Set<Subscription>(),
  recent: [],
});

export function subscribeToItemNotifications(viewerId: string, afterId: string | null, send: Subscription["send"]) {
  const subscription = { viewerId, send };
  subscriptions.add(subscription);
  const start = recent.findIndex(({ id }) => id === afterId) + 1;
  for (const entry of recent.slice(start)) {
    if (viewerId !== entry.ownerId && viewerId !== entry.actorId) {
      send({ ...entry.notification, ownerId: entry.ownerId }, entry.id);
    }
  }
  return () => { subscriptions.delete(subscription); };
}

export function notifyItemActivity(
  actor: { id: string; name: string | null },
  action: ItemNotification["action"],
  title: string,
  { ownerId, ownerName, isSection }: { ownerId: string; ownerName?: string; isSection?: boolean },
) {
  const notification = { action, title, ownerName, isSection, actor: actor.name?.trim() || "Nom non renseigné" };
  const id = randomUUID();
  recent.push({ id, ownerId, actorId: actor.id, notification });
  if (recent.length > 20) recent.shift();
  for (const { viewerId, send } of subscriptions) {
    if (viewerId !== ownerId && viewerId !== actor.id) send({ ...notification, ownerId }, id);
  }
}
