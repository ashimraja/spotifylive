import { Router } from 'express';
import type { CatalogTrack, DownloadTicket, TracksResponse } from '../../shared/api.js';
import { ApiError } from '../lib/errors.js';

const CACHEABLE = 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800';

export function trackRoutes(catalog: readonly CatalogTrack[]): Router {
  const router = Router();
  const find = (id: string) => {
    const track = catalog.find(t => t.id === id);
    if (!track) throw new ApiError(404, 'not_found', 'This track is not in the catalog.');
    return track;
  };

  router.get('/', (_req, res) => {
    const body: TracksResponse = { tracks: [...catalog], total: catalog.length };
    res.set('Cache-Control', CACHEABLE).json(body);
  });

  router.get('/:id', (req, res) => {
    res.set('Cache-Control', CACHEABLE).json(find(req.params.id));
  });

  /**
   * Answers with the provider's own URL instead of the audio itself, so large
   * files never pass through (or get billed to) a Vercel Function.
   */
  router.get('/:id/download', (req, res) => {
    const track = find(req.params.id);
    if (track.offlinePermission !== 'allowed') {
      throw new ApiError(403, 'download_not_permitted', 'The licence for this track does not allow offline copies.');
    }
    const ticket: DownloadTicket = {
      trackId: track.id,
      url: track.streamUrl,
      mimeType: track.mimeType,
      sizeBytes: track.sizeBytes,
      license: track.license,
    };
    // A permission can be withdrawn, so this answer is never cached.
    res.set('Cache-Control', 'no-store').json(ticket);
  });

  return router;
}
