import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";

interface StoredRoomMeta {
  updatedAt: string;
  expiresAt: string;
}

const ROOM_IDLE_MS = 30 * 60 * 1000;
const getRoomStore = () => getStore({ name: "stop-online-rooms", consistency: "strong" });

export const config: Config = {
  schedule: "@hourly",
};

export default async () => {
  const store = getRoomStore();
  const { blobs } = await store.list({ prefix: "room-" });
  let deleted = 0;

  await Promise.all(
    blobs.map(async (blob) => {
      const room = await store.get(blob.key, { type: "json" });

      if (!room) {
        return;
      }

      const typedRoom = room as StoredRoomMeta;
      const updatedAt = new Date(typedRoom.updatedAt).getTime();
      const expiresAt = new Date(typedRoom.expiresAt).getTime();
      const shouldDelete = Date.now() - updatedAt > ROOM_IDLE_MS || Date.now() > expiresAt;

      if (shouldDelete) {
        await store.delete(blob.key);
        deleted += 1;
      }
    }),
  );

  return Response.json({ deleted });
};
