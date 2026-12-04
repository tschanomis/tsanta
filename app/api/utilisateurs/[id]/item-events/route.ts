import { eventStream } from "@/lib/event-stream";
import { currentUser } from "@/lib/auth";
import { getUserProfile } from "@/lib/data/users";
import { subscribeToItemChanges } from "@/lib/item-events";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response(null, { status: 401 });
  const owner = await getUserProfile((await params).id);
  if (!owner) return new Response(null, { status: 404 });
  const ownerId = owner.id;

  return eventStream(request, (send) =>
    subscribeToItemChanges(ownerId, () => send("item.changed", {})),
  );
}
