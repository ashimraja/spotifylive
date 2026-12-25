import type { CatalogTrack } from '../../shared/api.js';
import tracks from './catalog.json' with { type: 'json' };

export const catalog = tracks as CatalogTrack[];
