import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../App';
import { library, player, settings } from '../src/services';

const catalog = ['Aria', 'Prelude'].map(title => ({
  id: title.toLowerCase(),
  title,
  artist: 'Kimiko Ishizaka',
  album: 'Goldberg',
  durationSeconds: 100,
  streamUrl: `https://audio.example/${title}.mp3`,
  mimeType: 'audio/mpeg',
  sizeBytes: 1000,
  artworkPath: '/artwork/x.png',
  license: { name: 'CC0', url: 'https://cc.example' },
  attribution: 'Kimiko Ishizaka',
  sourcePage: 'https://audio.example',
  offlinePermission: 'allowed',
}));

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.endsWith('/tracks')) return reply(200, { tracks: catalog });
    return reply(503, { error: { code: 'youtube_not_configured', message: 'The server has no YouTube key.' } });
  }) as unknown as typeof fetch;
});

test('a listener can browse, play, make a playlist, and reach YouTube only after agreeing', async () => {
  await render(<App />);
  await waitFor(() => expect(screen.getAllByText('Goldberg').length).toBeGreaterThan(0));

  // Play from Home: the mini-player appears.
  await fireEvent.press(screen.getAllByLabelText('Play Aria by Kimiko Ishizaka')[0]!);
  expect(player.useStore.getState().queue).toMatchObject({ currentId: 'aria', order: ['aria', 'prelude'] });
  expect(screen.getByLabelText('Now playing: Aria by Kimiko Ishizaka. Open player')).toBeTruthy();

  // Song menu > Add to playlist > New playlist.
  await fireEvent.press(screen.getAllByLabelText('More options for Aria')[0]!);
  await fireEvent.press(screen.getByText('Add to playlist'));
  await fireEvent.press(screen.getByText('New playlist'));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Evening');
  await fireEvent.press(screen.getByText('Create playlist'));
  await waitFor(() =>
    expect(library.useStore.getState().playlists).toMatchObject([{ name: 'Evening', items: ['audio:aria'] }]),
  );

  // Library search.
  await fireEvent.press(screen.getByText('Search'));
  await fireEvent.changeText(screen.getByPlaceholderText('Songs, artists or albums'), 'prel');
  await waitFor(() => expect(screen.getAllByLabelText('Play Prelude by Kimiko Ishizaka').length).toBeGreaterThan(0));

  // YouTube asks for agreement before the first request, then explains a missing key.
  await fireEvent.press(screen.getByText('YouTube'));
  expect(jest.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/youtube/search'))).toBe(false);
  await fireEvent.press(screen.getByText('Agree and continue'));
  await waitFor(() => expect(settings.useStore.getState().youtubeAccepted).toBe(true));
  await waitFor(() => expect(screen.getByText('YouTube is not set up')).toBeTruthy(), { timeout: 3000 });
});
