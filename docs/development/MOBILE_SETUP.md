# Planie Mobile development

Planie Mobile is an Android and iOS Expo application in `apps/mobile`. It uses the same Hono Worker and D1 database as the Next.js application. Start with a development build for the `planie` scheme and device authentication.

## Install and start

From the repository root, use pnpm 10 and Node.js 22.13 or newer in the Node 22 line.

```powershell
pnpm install
Copy-Item apps/mobile/.env.example apps/mobile/.env.local
pnpm db:migrate:local
pnpm dev:api
```

Set up `apps/api/.dev.vars` from the [repository README](../../README.md) before starting Wrangler. Run the local migration on first setup and after local migration files change. The API health check is `GET http://127.0.0.1:8787/api/health`. For development builds, run Metro from another terminal.

```powershell
pnpm dev:mobile --dev-client --localhost
pnpm dev:mobile:android
```

The Android command automatically forwards the API and Metro ports through ADB.

For iOS, run `pnpm --filter mobile ios` on macOS with Xcode installed. Run `adb devices` before Android build and select the intended emulator or device. Android Studio supplies the SDK and an emulator. Android development requires JDK 21; Java 25 can fail during the React Native CMake/Prefab step. On Windows, use Android Studio's bundled JDK before running the Android build:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
java -version
pnpm dev:mobile:android
```

In Git Bash, use:

```bash
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
pnpm dev:mobile:android
```

Point `ANDROID_HOME` and `JAVA_HOME` to the installed SDK and JDK if autodetection fails.

## API address on devices

| Environment                                           | `EXPO_PUBLIC_API_URL`                                     | Setup                                                                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Android emulator or Android device connected over USB | `http://127.0.0.1:8787`                                   | Run `adb reverse tcp:8787 tcp:8787` while Wrangler is running. If Metro is bound to localhost, also run `adb reverse tcp:8081 tcp:8081`. |
| Android or iOS on a device without USB forwarding     | An HTTPS development API origin reachable from the device | Use a test Worker and database. Configure its API and Web HTTPS origins as documented in the root README.                                |
| iOS Simulator on the API host                         | `http://127.0.0.1:8787`                                   | Start Wrangler on the host and verify the simulator reaches the health endpoint.                                                         |

The Android emulator alias `10.0.2.2` and LAN IPs appear as non-loopback URLs to the Worker. The Worker requires valid HTTPS settings for `BETTER_AUTH_URL` and `CORS_ORIGIN` on those requests and can return `API_ORIGIN_NOT_CONFIGURED` with the default local setup. Use loopback forwarding for local Android builds. The mobile app accepts HTTP loopback only in debug builds and requires HTTPS for a network API. Values prefixed with `EXPO_PUBLIC_` are visible in the app bundle. Worker secrets belong in the API environment.

## Source layout

| Path under `apps/mobile`               | Purpose                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| `app/`                                 | Expo Router entry points, auth and tab layouts, and project routes.                    |
| `src/features/`                        | Sign-in and registration screens, project queries, preferences and feature screens.    |
| `src/components/`                      | Safe area, scroll container, inputs, buttons and screen states.                        |
| `src/lib/api/`                         | API origin validation, typed Hono envelopes, timeout, cancellation and error handling. |
| `src/lib/auth/`                        | Official Better Auth Expo client and SecureStore session configuration.                |
| `src/lib/query/`, `src/providers/`     | TanStack Query cache, app focus handling, and navigation and safe-area providers.      |
| `src/constants/theme.ts`, `global.css` | Planie theme and NativeWind entry point.                                               |
| `assets/images/`                       | Development app icon, adaptive icon and splash asset.                                  |

The root route verifies the session and moves to `/login` or `/dashboard`. The tabs are Dashboard, Projects, Inbox, Assistant and Settings. The Projects list uses the real paged API and opens `/projects/:projectId`, with linked task and settings screens. All three project screens use the same cached project detail and require a server-confirmed session. Inbox, Assistant, project task management and project editing are placeholders.

TanStack Query owns the project and session data. Zustand owns the in-memory navigation-motion preference. React Hook Form and Zod handle auth form validation. Mobile imports `@repo/shared` via `workspace:*` for project domain statuses. The Scheduling Engine stays independent.

The Mobile package keeps runtime scripts and dependencies in `package.json`, application settings in `app.json`, and build profiles in `eas.json`. The TypeScript and styling files are `tsconfig.json`, `metro.config.js`, `babel.config.js`, `tailwind.config.js`, `global.css`, `nativewind-env.d.ts` and `src/types/assets.d.ts`. The Jest preset is in `jest.config.cjs`. Client environment settings start from `.env.example`. The committed images are `icon.png`, `adaptive-icon.png` and `splash-icon.png`.

The root `package.json` adds the start command and React type peer declaration, and `pnpm-lock.yaml` records the new dependency graph. Root ESLint, Git and Prettier settings cover Mobile source and generated files. The API manifest and auth module add the Expo plugin. The API audit tests cover the Expo session lifecycle and origin checks. The Web skeleton imports its React type explicitly to resolve the two apps' React type versions.

## Authentication

The email and password forms call the existing Better Auth routes. The official Expo client stores session cookies in SecureStore, scoped to the API origin. The app confirms a stored session on startup and rechecks it when returning to the foreground. A rejected session clears the private query cache and disables access to protected screens. Business requests attach the native session cookie to the configured API origin.

The Better Auth server recognizes the `planie://` scheme within the auth handler. The Expo OAuth proxy path is disabled because the mobile app uses email and password. The existing Web origin and Hono request checks continue to apply. Use a custom development build to test the scheme. Expo Go may be useful for basic tooling checks when it matches the SDK, while full authentication verification uses the Planie development build.

## Styling and dependencies

NativeWind 4 uses the Tailwind CSS 3 preset, Expo Babel preset and NativeWind Metro wrapper. `global.css` is imported from the root layout. `nativewind-env.d.ts` adds React Native `className` types. Design tokens live in `src/constants/theme.ts`; reusable controls also work with React Native `StyleSheet`.

The package manifest declares the dependency ranges and `pnpm-lock.yaml` contains the exact resolutions. Run `pnpm --filter mobile list --depth 0` to print the installed versions.

| Scope       | Resolved packages                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application | `@babel/runtime` `7.29.16`, `@better-auth/expo` `1.7.28`, `@expo/vector-icons` `15.1.1`, `@hookform/resolvers` `7.0.9`, `@repo/shared` (workspace), `@tanstack/react-query` `5.108.4`, `better-auth` `1.7.28`, `expo` `57.0.34`, `expo-constants` `57.0.25`, `expo-dev-client` `57.0.22`, `expo-font` `57.0.4`, `expo-linking` `57.0.14`, `expo-router` `57.0.32`, `expo-secure-store` `57.0.4`, `expo-splash-screen` `57.0.12`, `expo-status-bar` `57.0.1`, `expo-system-ui` `57.0.4`, `expo-web-browser` `57.0.3`, `nativewind` `4.2.7`, `react` `19.2.3`, `react-dom` `19.2.3`, `react-hook-form` `7.92.0`, `react-native` `0.86.3`, `react-native-css-interop` `0.2.7`, `react-native-reanimated` `4.5.1`, `react-native-safe-area-context` `5.7.0`, `react-native-screens` `4.26.2`, `react-native-url-polyfill` `4.0.0`, `react-native-worklets` `0.10.1`, `zod` `4.6.7`, `zustand` `5.1.0` |
| Tooling     | `@react-native/metro-config` `0.86.3`, `@types/jest` `29.5.14`, `@types/node` `20.19.43`, `@types/react` `19.2.18`, `@types/react-dom` `19.2.7`, `babel-preset-expo` `57.0.17`, `jest` `29.7.0`, `jest-expo` `57.0.6`, `tailwindcss` `3.4.19`, `typescript` `6.0.3`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Web and Mobile use the React versions expected by Next.js and Expo respectively. The root pnpm extension declares the React type peer used by `cmdk` so its declarations resolve against the Web app's types. `react-dom` stays a direct Mobile dependency because `expo-router` peers on it; removing it makes pnpm install an unmet 19.3.0 peer.

The Expo SDK is 57.0.0 (`sdkVersion` in `expo config --type public`).

## Verification and troubleshooting

```powershell
pnpm --filter mobile exec expo config --type public
pnpm --filter mobile exec expo install --check
pnpm --filter mobile typecheck
pnpm --filter mobile lint
pnpm --filter mobile test
pnpm typecheck:all
pnpm --filter web build
pnpm --filter api build
pnpm test:api
```

After changing the API URL, restart Metro so the app receives the new value. If the device cannot reach the API, confirm the host health check, then check the device connection with `adb reverse --list` or open the HTTPS health URL on the device. If the dev client cannot find Metro, verify port 8081 forwarding and open the project URL from the development launcher. If Metro serves an old bundle, restart it with `--clear`. Rebuild the development client after native dependency or config-plugin changes.

On Windows, the Ninja version bundled with CMake 3.22.1 can fail with `build.ninja still dirty after 100 tries` when a pnpm dependency path is long. Install CMake 4.1.1 through Android Studio and set `cmake.dir=<Android SDK path>/cmake/4.1.1` in the generated, ignored `apps/mobile/android/local.properties`. Use forward slashes in that file.

For an emulator smoke test, use a test account and a project in a local or staging database. Sign in, open the project from the Projects tab, and visit its Tasks and Settings routes. Restart the app and confirm that the session restores. After signing out, opening the same project link should return to sign-in.

### Verification on Windows

Last verified with `pnpm install`, `expo install --check`, `expo config --type public`, Mobile typecheck, lint and tests (2 suites, 7 tests), `pnpm typecheck:all`, and API tests (11 files, 123 tests), all exit 0. `pnpm install` reports no peer dependency warnings. The Web build and API Worker dry-run build also exited 0 in the same pass.

Emulator, device, and Metro runs were not re-verified in this pass. iOS native runs, physical-device testing, and EAS cloud builds require a separate environment.

## EAS Build

`apps/mobile/eas.json` declares development, preview and production profiles. Development includes Expo Dev Client and preview uses internal distribution. Set the appropriate HTTPS API origin on the EAS environment, link the app to the organization's EAS project and confirm permanent bundle identifiers before configuring signing or submitting to stores. The `com.anonymous.planie` identifiers are development placeholders.

## Known limitations

- Inbox, Assistant, tasks, and settings features are placeholders.
- Loading, error, and empty states share one `ScreenState` component rather than separate components.
- The Better Auth Expo plugin's development `exp://` trusted origin is disabled by `init: undefined` in `apps/api/src/modules/auth/auth.ts`.
- iOS native runs, physical-device tests, and EAS cloud builds are not verified on Windows.
- The `com.anonymous.planie` bundle and package identifiers must be replaced before store release.
