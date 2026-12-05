import "server-only";
import { randomUUID } from "node:crypto";
import type { Theme } from "@/app/suggestions/themes";

export type ItemNotification = {
  action: "added" | "edited" | "deleted" | "reserved" | "released";
  actor: string;
  title: string;
  ownerName?: string;
  isSection?: boolean;
};

export type Notification =
  | (ItemNotification & { ownerId: string })
  | { actor: string; theme: Theme };

type Subscription = {
  viewerId: string;
  send: (notification: Notification, id: string) => void;
};
type Entry = { id: string; actorId: string; notification: Notification };
const runtime = globalThis as typeof globalThis & {
  santaNotifications?: { subscriptions: Set<Subscription>; recent: Entry[] };
};
const { subscriptions, recent } = (runtime.santaNotifications ??= {
  subscriptions: new Set<Subscription>(),
  recent: [],
});

function deliver({ id, actorId, notification }: Entry, { viewerId, send }: Subscription) {
  if (viewerId === actorId || ("ownerId" in notification && viewerId === notification.ownerId)) return;
  send(notification, id);
}

export function subscribeToNotifications(viewerId: string, afterId: string | null, send: Subscription["send"]) {
  const subscription = { viewerId, send };
  subscriptions.add(subscription);
  const start = recent.findIndex(({ id }) => id === afterId) + 1;
  for (const entry of recent.slice(start)) {
    deliver(entry, subscription);
  }
  return () => { subscriptions.delete(subscription); };
}

type Actor = { id: string; name: string | null };

function publish(actorId: string, notification: Notification) {
  const entry = { id: randomUUID(), actorId, notification };
  recent.push(entry);
  if (recent.length > 20) recent.shift();
  for (const subscription of subscriptions) deliver(entry, subscription);
}

export function notifyItemActivity(
  actor: Actor,
  action: ItemNotification["action"],
  title: string,
  { ownerId, ownerName, isSection }: { ownerId: string; ownerName?: string; isSection?: boolean },
) {
  publish(actor.id, { action, title, ownerId, ownerName, isSection, actor: actor.name?.trim() || "Nom non renseigné" });
}

export function notifySuggestionPosted(actor: Actor, theme: Theme) {
  publish(actor.id, { theme, actor: actor.name?.trim() || "Nom non renseigné" });
}
