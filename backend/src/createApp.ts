import express, { type Express } from 'express';
import type { CatalogTrack, HealthResponse } from '../shared/api.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import type { YouTubeClient } from './lib/youtube.js';
import { trackRoutes } from './routes/tracks.js';
import { youtubeRoutes } from './routes/youtube.js';

export interface AppDependencies {
  catalog: readonly CatalogTrack[];
  youtube: YouTubeClient;
  /** Folder of static files. On Vercel the CDN serves `public/` before Express runs. */
  publicDir?: string;
}

export function createApp({ catalog, youtube, publicDir }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  if (publicDir) app.use(express.static(publicDir));

  app.get('/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      youtubeConfigured: youtube.configured,
      catalogSize: catalog.length,
    };
    res.set('Cache-Control', 'no-store').json(body);
  });
  app.use('/youtube', youtubeRoutes(youtube));
  app.use('/tracks', trackRoutes(catalog));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
