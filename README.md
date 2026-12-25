# Nocturne

A personal music player for Android and iOS. It plays free classical and ambient recordings, your own files, and licensed streams, with offline copies and background playback. It also searches YouTube and plays videos in YouTube's own player.

- `mobile/`: React Native CLI app (TypeScript, New Architecture)
- `backend/`: Express API for Vercel (TypeScript)
- `backend/shared/api.ts`: types used by both. The app needs the `backend` folder next to it to build.
- `docs/`: [architecture](docs/architecture.md), [limits and licences](docs/limits-and-licences.md)

## Requirements

- Node 22.9 or later, up to 24
- Android: JDK 17, Android Studio with an SDK and an emulator, `ANDROID_HOME` set
- iOS (Mac only): Xcode and CocoaPods
- About 10 GB of free disk space for one platform's build

## Run it locally

Run every command from the project's main folder.

Install once:

```bash
cd backend && npm install && cd ../mobile && npm install
```

Terminal 1, the API on port 3000:

```bash
cd backend && npm run dev
```

Terminal 2, Metro:

```bash
cd mobile && npm start
```

Terminal 3, the Android app:

```bash
cd mobile && npm run android -- --active-arch-only
```

If `JAVA_HOME` is not JDK 17, set it first: `export JAVA_HOME=$(/usr/libexec/java_home -v 17)`.

On Android 17, a debug build asks to find nearby devices. Tap **Allow**: React Native needs it to reach Metro on your computer, and without it you get "Unable to load script". Release builds do not ask.

**A real Android phone** over USB reaches your computer like this. Then set the server address to `http://localhost:3000` in the app's Settings.

```bash
adb reverse tcp:8081 tcp:8081 && adb reverse tcp:3000 tcp:3000
```

**iOS:**

```bash
cd mobile/ios && pod install && cd .. && npm run ios
```

## YouTube search

Everything else works without this. It needs a free API key:

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project. No billing account is needed.
2. Under **APIs & Services > Library**, enable **YouTube Data API v3**.
3. Under **APIs & Services > Credentials**, choose **Create credentials > API key**.
4. Edit the key. Under **API restrictions**, allow only YouTube Data API v3. Leave application restrictions off, because Vercel has no fixed address.
5. Locally: copy `backend/.env.example` to `backend/.env`, fill in `YOUTUBE_API_KEY`, and restart the API.

The key stays on the server. Never put it in the app.

## Deploy the API to Vercel

```bash
cd backend && npx vercel login
```

```bash
cd backend && npx vercel link
```

```bash
cd backend && npx vercel env add YOUTUBE_API_KEY production
```

```bash
cd backend && npx vercel --prod
```

`vercel.json` already selects the Express preset. If you import the repository on the Vercel website instead, set the **Root Directory** to `backend`.

Check it with `https://YOUR-PROJECT.vercel.app/health`. It reports whether the YouTube key was found. If you add or change the key later, deploy again. Then put that address in `PRODUCTION_API_URL` in [`mobile/src/config/env.ts`](mobile/src/config/env.ts), or type it under **Settings > Address** in the app.

## Install a release build on your phone

A release build needs an `https` server address, so deploy first.

```bash
cd mobile/android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

```bash
adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
```

It is signed with the template's debug key, which is fine for your own phone. Create [your own key](https://reactnative.dev/docs/signed-apk-android) before you give the app to anyone.

## API

| Route | Returns |
| --- | --- |
| `GET /health` | Status, and whether YouTube is set up |
| `GET /tracks` | The authorized audio catalog |
| `GET /tracks/:id` | One track |
| `GET /tracks/:id/download` | The provider's direct address, if offline copies are allowed |
| `GET /youtube/search?q=` | Videos, with `pageToken` for more |
| `GET /youtube/videos/:id` | One video |
| `GET /youtube/videos?ids=` | Several, to refresh saved details |

## Tests

```bash
cd backend && npm run typecheck && npm test
```

```bash
cd mobile && npm run typecheck && npm run lint && npm test
```
