import "server-only";

type Send = (event: string, data: object, id?: string) => void;

export function eventStream(request: Request, subscribe: (send: Send) => () => void) {
  const encoder = new TextEncoder();
  const heartbeat = encoder.encode(": heartbeat\n\n");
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
      const unsubscribe = subscribe((event, data, id) => {
        if ((controller.desiredSize ?? 0) <= 0) {
          close();
          return;
        }
        const eventId = id === undefined ? "" : `id: ${id}\n`;
        controller.enqueue(encoder.encode(`${eventId}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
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
  }, { highWaterMark: 32 });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
    },
  });
}
