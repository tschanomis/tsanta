import { currentUser } from "@/lib/auth";
import { eventStream } from "@/lib/event-stream";
import { subscribeToItemNotifications } from "@/lib/item-notifications";

export async function GET(request: Request) {
  const viewer = await currentUser();
  if (!viewer) return new Response(null, { status: 401 });

  return eventStream(request, (send) =>
    subscribeToItemNotifications(viewer.id, request.headers.get("last-event-id"),
      (notification, id) => send("item.activity", notification, id)),
  );
}
