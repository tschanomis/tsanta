import { currentUser } from "@/lib/auth";
import { getUserProfile } from "@/lib/data/users";
import { subscribeToItemChanges } from "@/lib/item-events";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response(null, { status: 401 });
  const owner = await getUserProfile((await params).id);
  if (!owner) return new Response(null, { status: 404 });
  const ownerId = owner.id;

  const encoder = new TextEncoder();
  const heartbeat = encoder.encode(": heartbeat\n\n");
  const changed = encoder.encode("event: item.changed\ndata: {}\n\n");
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      if (request.signal.aborted) {
        controller.close();
        return;
      }

      const close = () => {
        cleanup();
        controller.close();
      };
      const unsubscribe = subscribeToItemChanges(ownerId, () => {
        if ((controller.desiredSize ?? 0) > 0) controller.enqueue(changed);
        else close();
      });
      const keepAlive = setInterval(() => {
        if ((controller.desiredSize ?? 0) > 0) controller.enqueue(heartbeat);
      }, 15_000);
      // La reconnexion repasse par le contrôle de session.
      const expires = setTimeout(close, 5 * 60_000);
      cleanup = () => {
        unsubscribe();
        clearInterval(keepAlive);
        clearTimeout(expires);
        request.signal.removeEventListener("abort", close);
      };
      request.signal.addEventListener("abort", close, { once: true });
      controller.enqueue(heartbeat);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
    },
  });
}
