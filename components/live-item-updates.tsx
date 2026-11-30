"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function LiveItemUpdates({ ownerId }: { ownerId: string }) {
  const router = useRouter();

  useEffect(() => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const events = new EventSource(`${basePath}/api/utilisateurs/${ownerId}/item-events`);
    const refresh = () => router.refresh();
    // Relire la liste à l'ouverture et après une coupure pour rattraper les changements.
    events.addEventListener("open", refresh);
    events.addEventListener("item.changed", refresh);
    return () => events.close();
  }, [ownerId, router]);

  return null;
}
