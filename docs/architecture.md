# Architecture

## Where things are

| Folder in `mobile/` | Purpose |
| --- | --- |
| `src/screens`, `src/components`, `src/navigation`, `src/theme` | Interface |
| `src/state` | Zustand stores: library, settings, open sheet and messages |
| `src/audio` | Player logic, queue, and the adapter around the native audio library |
| `src/downloads` | Permission check, transfer, storage |
| `src/library` | Import, streams, local search |
| `src/youtube` | Search and the embedded player page |
| `src/db` | SQLite migrations and repositories |
| `src/api` | Client for the backend |
| `src/services.ts` | Creates and connects all of the above |
| `specs/`, `android/.../metadata`, `ios/Nocturne/RCTAudioMetadata.mm` | Native module that reads tags and cover art |

## Two kinds of media

`AudioTrack` and `YouTubeRef` are separate types in `src/types/media.ts`. Only an `AudioTrack` can enter the player, the queue or the downloads. Playlists and favorites hold both. Each track stores its source (catalog, import or stream), its licence, and whether offline copies are allowed.

## Audio

The app uses [react-native-nitro-player](https://github.com/riteshshukla04/react-native-nitro-player) (MIT), which builds on Media3 and AVPlayer.

| Considered | Why not |
| --- | --- |
| `react-native-track-player` 5 | Its licence allows only personal or educational use and forbids redistribution |
| `react-native-track-player` 4 | Apache-2.0, but predates React Native's New Architecture |

All use goes through `src/audio/engine.ts`, so replacing the library means writing one adapter. Google Cast is left out: by a Gradle property on Android, and by an empty stand-in pod (`ios/NoCast`) on iOS.

`@dr.pogodin/react-native-fs` stays at 2.41.0. Version 2.42 needs React Native 0.89 on iOS.

## Data

Everything personal is in SQLite on the device: favorites, playlists, history, download records, track details, preferences, queue and position. The server keeps nothing, so it needs no database. Accounts or sync between devices would need one; Neon's free Postgres would be the first choice.

## Downloads

1. The app checks that the track allows offline copies, then asks the server for the address. The server refuses tracks that do not allow it.
2. It checks free space.
3. It downloads straight from the provider to a `.part` file in the app's private storage, and shows progress.
4. It renames the finished file and records it. From then on the player uses the local file.

A lost connection, or closing the app, ends the download. The partial file is deleted and the song appears under "Didn't finish" with a retry button. Downloads restart from the beginning.

## No MP3 conversion

The app has none, because it needs none. Android and iOS both play MP3, AAC/M4A, FLAC and WAV directly. Android also plays Ogg and Opus; support on iOS varies. Converting would lose quality, and the free tools for it add tens of megabytes to the app.

## Changing the catalog

`backend/scripts/build-catalog.ts` lists the recordings and builds `backend/src/data/catalog.json`. Add only audio whose licence allows streaming, then run `npm run catalog`.
