// Vercel's Express entry point: it looks for this path, for an `express`
// import and for a default-exported app. Locally, local.ts wraps the same app.
import 'express';
import { fileURLToPath } from 'node:url';
import { createApp } from './createApp.js';
import { catalog } from './data/catalog.js';
import { createYouTubeClient } from './lib/youtube.js';

const app = createApp({
  catalog,
  youtube: createYouTubeClient({
    apiKey: process.env.YOUTUBE_API_KEY?.trim() || undefined,
    region: process.env.YOUTUBE_REGION?.trim() || undefined,
  }),
  ...(process.env.VERCEL ? {} : { publicDir: fileURLToPath(new URL('../public', import.meta.url)) }),
});

export default app;
