"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { themes } from "@/app/suggestions/themes";
import type { ItemNotification, Notification } from "@/lib/item-notifications";

const verbs = {
  added: "a ajouté",
  edited: "a modifié",
  deleted: "a supprimé",
  reserved: "a réservé",
  released: "a libéré",
} satisfies Record<ItemNotification["action"], string>;

function notificationMessage(notification: Notification) {
  if ("theme" in notification) {
    return <><strong>{notification.actor}</strong> a publié un message dans les suggestions « {themes[notification.theme]} ».</>;
  }

  const { actor, action, title, ownerName, isSection } = notification;
  const itemLabel = isSection === undefined ? "" : isSection ? " la section" : " le cadeau";
  return <><strong>{actor}</strong> {verbs[action]}{itemLabel} « {title} »{ownerName && <> chez <strong>{ownerName}</strong></>}.</>;
}

export function NotificationBell({ userId }: { userId: string }) {
  const panel = useRef<HTMLDetailsElement>(null);
  const history = useRef<HTMLUListElement>(null);
  const seen = useRef(new Set<string>());
  const read = useRef(new Set<string>());
  const storageKey = "santa:notifications:read:" + userId;
  const [entries, setEntries] = useState<(Notification & { id: string })[]>([]);
  const [unread, setUnread] = useState(0);
  const [disconnected, setDisconnected] = useState(false);

  const markRead = useCallback((ids: Iterable<string>) => {
    for (const id of ids) {
      read.current.delete(id);
      read.current.add(id);
    }
    read.current = new Set([...read.current].slice(-20));
    try {
      localStorage.setItem(storageKey, [...read.current].join(","));
    } catch {
      // The current tab still remembers read notifications.
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) read.current = new Set(saved.split(",").slice(-20));
    } catch {
      // Storage can be disabled by the browser.
    }
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const events = new EventSource(`${basePath}/api/notifications`);
    events.onopen = () => setDisconnected(false);
    events.onerror = () => setDisconnected(true);
    events.addEventListener("item.activity", (event: MessageEvent<string>) => {
      const id = event.lastEventId;
      const received = seen.current;
      if (received.has(id)) return;
      received.add(id);
      if (received.size > 20) {
        for (const oldest of received) {
          received.delete(oldest);
          break;
        }
      }
      const notification: Notification = JSON.parse(event.data);
      const entry = { ...notification, id };
      setEntries((previous) => [entry, ...previous].slice(0, 20));
      if (panel.current?.open) {
        markRead([id]);
      } else {
        setUnread([...received].filter((receivedId) => !read.current.has(receivedId)).length);
      }
    });
    return () => events.close();
  }, [storageKey, markRead]);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const menu = panel.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return (
    <details ref={panel} className="relative" onToggle={(event) => {
      if (event.currentTarget.open) {
        markRead(seen.current);
        setUnread(0);
        history.current?.scrollTo({ top: 0 });
      }
    }}>
      <summary className="relative flex size-11 cursor-pointer list-none items-center justify-center rounded-md text-zinc-200 hover:bg-zinc-800">
        <span className="sr-only">Notifications{unread > 0 && ` (${unread} non lues)`}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-5">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        {unread > 0 && <span aria-hidden="true" className="absolute top-1 right-0 rounded-full bg-pink-400 px-1.5 text-xs font-semibold text-zinc-950">{unread}</span>}
      </summary>
      <div className="absolute top-full right-0 z-30 mt-2 w-64 max-w-[calc(100vw-5rem)] rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-200 shadow-lg">
        <p className="font-semibold">Notifications</p>
        {disconnected && <p role="status" className="mt-2 text-amber-300">Connexion aux notifications interrompue.</p>}
        <ul ref={history} role="log" aria-label="Activité récente" className="mt-2 max-h-72 divide-y divide-zinc-700 overflow-y-auto">
          {entries.length === 0 && <li className="py-2 text-zinc-400">Aucune notification pour le moment.</li>}
          {entries.map((entry) => {
            const href = "theme" in entry
              ? { pathname: "/suggestions", query: { theme: entry.theme } }
              : `/utilisateurs/${entry.ownerId}`;
            return (
              <li key={entry.id} className="wrap-break-word">
                <Link href={href} className="block rounded py-2 hover:bg-zinc-800" onClick={() => {
                  if (panel.current) panel.current.open = false;
                }}>
                  {notificationMessage(entry)}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
