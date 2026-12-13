// Local development server. Production runs the same app on Vercel (see src/app.ts).
import "dotenv/config";
import { serve } from "@hono/node-server";
import { app } from "./app.js";

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Tab API listening on http://localhost:${info.port}`);
});
