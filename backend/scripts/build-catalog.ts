/**
 * Regenerates src/data/catalog.json from Internet Archive metadata.
 * Refuses any item whose licence is not a public-domain dedication, so a
 * catalog entry can always be marked as downloadable.
 */
import { writeFile } from 'node:fs/promises';
import type { CatalogTrack } from '../shared/api.js';

interface Pick { id: string; file: string; title: string }
interface Collection {
  item: string;
  artist: string;
  album: string;
  attribution: string;
  picks: Pick[];
}

const GOLD_A = 'Kimiko Ishizaka - J.S. Bach- -Open- Goldberg Variations, BWV 988 (Piano) - ';
const GOLD_B = 'KimikoIshizaka-J.s.Bach--open-GoldbergVariationsBwv988piano-';

const collections: Collection[] = [
  {
    item: 'musopen-chopin',
    artist: 'Frédéric Chopin',
    album: 'Nocturnes and Waltzes',
    attribution: 'Musopen, The Complete Chopin Collection',
    picks: [
      { id: 'chopin-op9-1', file: 'NocturneOp.9No.1InBFlatMinor.mp3', title: 'Nocturne in B-flat minor, Op. 9 No. 1' },
      { id: 'chopin-op9-2', file: 'Nocturne Op. 9 no. 2 in E flat major.mp3', title: 'Nocturne in E-flat major, Op. 9 No. 2' },
      { id: 'chopin-op9-3', file: 'NocturneOp.9No.3.mp3', title: 'Nocturne in B major, Op. 9 No. 3' },
      { id: 'chopin-op27-2', file: 'NocturneOp27No2.mp3', title: 'Nocturne in D-flat major, Op. 27 No. 2' },
      { id: 'chopin-op48-1', file: 'Nocturne Op. 48 no. 1 in C minor.mp3', title: 'Nocturne in C minor, Op. 48 No. 1' },
      { id: 'chopin-op55-1', file: 'Nocturne Op. 55 no. 1 in F minor.mp3', title: 'Nocturne in F minor, Op. 55 No. 1' },
      { id: 'chopin-op72-1', file: 'NocturneOp.72No.1InEMinor.mp3', title: 'Nocturne in E minor, Op. 72 No. 1' },
      { id: 'chopin-op64-2', file: 'Waltz Op. 64 no. 2 in C sharp minor.mp3', title: 'Waltz in C-sharp minor, Op. 64 No. 2' },
      { id: 'chopin-op64-1', file: 'Waltz Op. 64 no. 1 in D flat major.mp3', title: 'Minute Waltz, Op. 64 No. 1' },
    ],
  },
  {
    item: 'OpenGoldbergVariations',
    artist: 'Kimiko Ishizaka',
    album: 'Open Goldberg Variations',
    attribution: 'Kimiko Ishizaka, The Open Goldberg Variations (J.S. Bach, BWV 988)',
    picks: [
      { id: 'goldberg-aria', file: `${GOLD_A}01 Aria.mp3`, title: 'Aria' },
      { id: 'goldberg-01', file: `${GOLD_A}02 Variatio 1 a 1 Clav..mp3`, title: 'Variation 1' },
      { id: 'goldberg-05', file: `${GOLD_A}06 Variatio 5 a 1 ovvero 2 Clav..mp3`, title: 'Variation 5' },
      { id: 'goldberg-07', file: `${GOLD_A}08 Variatio 7 a 1 ovvero 2 Clav..mp3`, title: 'Variation 7' },
      { id: 'goldberg-13', file: `${GOLD_A}14 Variatio 13 a 2 Clav..mp3`, title: 'Variation 13' },
      { id: 'goldberg-30', file: `${GOLD_B}30Variatio30A1Clav.Quodlibet.mp3`, title: 'Variation 30, Quodlibet' },
      { id: 'goldberg-dacapo', file: `${GOLD_B}31AriaDaCapoEFine.mp3`, title: 'Aria da Capo' },
    ],
  },
  {
    item: 'ascent',
    artist: 'Scrap Heap',
    album: 'Ascent',
    attribution: 'Scrap Heap, Ascent (Album-a-Day project)',
    picks: [
      { id: 'ascent-01', file: '01-ascent.mp3', title: 'Ascent' },
      { id: 'ascent-05', file: '05-rift.mp3', title: 'Rift' },
      { id: 'ascent-06', file: '06-cinders.mp3', title: 'Cinders' },
      { id: 'ascent-07', file: '07-shoreline.mp3', title: 'Shoreline' },
      { id: 'ascent-08', file: '08-twinkling_twilight.mp3', title: 'Twinkling Twilight' },
    ],
  },
];

const PUBLIC_DOMAIN = /creativecommons\.org\/(publicdomain\/(zero|mark)|licenses\/publicdomain)/;

const seconds = (length: string) =>
  Math.round(length.split(':').reduce((total, part) => total * 60 + Number(part), 0));

async function load(collection: Collection): Promise<CatalogTrack[]> {
  const response = await fetch(`https://archive.org/metadata/${collection.item}`);
  if (!response.ok) throw new Error(`${collection.item}: HTTP ${response.status}`);
  const body = (await response.json()) as {
    metadata: { licenseurl?: string };
    files: Array<{ name: string; length?: string; size?: string }>;
  };
  const licenseUrl = body.metadata.licenseurl ?? '';
  if (!PUBLIC_DOMAIN.test(licenseUrl)) {
    throw new Error(`${collection.item}: "${licenseUrl}" is not a public-domain licence`);
  }
  return collection.picks.map(pick => {
    const file = body.files.find(f => f.name === pick.file);
    if (!file?.length || !file.size) throw new Error(`${collection.item}: missing ${pick.file}`);
    return {
      id: pick.id,
      title: pick.title,
      artist: collection.artist,
      album: collection.album,
      durationSeconds: seconds(file.length),
      streamUrl: `https://archive.org/download/${collection.item}/${encodeURIComponent(pick.file)}`,
      mimeType: 'audio/mpeg',
      sizeBytes: Number(file.size),
      artworkPath: `/artwork/${pick.id}.png`,
      license: {
        name: licenseUrl.includes('/zero/') ? 'CC0 1.0' : 'Public Domain',
        url: licenseUrl.replace('http:', 'https:'),
      },
      attribution: collection.attribution,
      sourcePage: `https://archive.org/details/${collection.item}`,
      offlinePermission: 'allowed' as const,
    };
  });
}

const tracks = (await Promise.all(collections.map(load))).flat();
await writeFile(new URL('../src/data/catalog.json', import.meta.url), JSON.stringify(tracks, null, 2) + '\n');
console.log(`Wrote ${tracks.length} tracks`);
