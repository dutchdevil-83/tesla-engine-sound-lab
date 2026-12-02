# Mobile engine sound lab

Open **Mobiele rijsimulator** in the project portal or append `#/drive` to its URL. Start with low device volume and the phone speaker. Configure while parked or let a passenger operate it. The mobile app uses local synthesis and requires only a supported foreground browser. Its controls, virtual RPM, gear and throttle describe the synthesized engine.

## Preview and install

Use the Node version from CI and run these commands from `web/`.

```sh
npm ci
npm run validate
npm run build -- --base=/tesla-engine-sound-lab/
npm run preview -- --base=/tesla-engine-sound-lab/ --host 127.0.0.1
```

Open `http://localhost:4173/tesla-engine-sound-lab/#/drive` (or Vite's printed port). For a real phone use a trusted HTTPS preview of the production build at the matching path. A plain HTTP LAN IP does not provide the required secure context. On the first online visit allow the service worker to install. In Safari use Share → Add to Home Screen where available, or Chrome's install menu on Android. Switch offline, relaunch and test Simulation before depending on the cache. Browser storage eviction requires another online visit. Cache updates wait for all windows of the previous release to close.

Tap **Start engine** to unlock audio. GPS Automatic then requests location permission. A valid stationary fix shows zero and the engine idles. A dash means no valid motion. The displayed accuracy is the reported horizontal position uncertainty. Signal failure fades the voice. Choose **Use simulation** after a permission denial, then start again. Stop ends the session and clears the location watch.

Manual mode provides independent RPM, throttle and gear controls. The shown road speed is calculated. Simulation loops a scripted drive. Replay steps through a fixed time/speed fixture. Select any of the five profiles during playback and use **Drivetrain & sound settings** for ratios, shift points, response and tone. The profile parameters come from the versioned Python package specification. The two runtimes render independently. Only settings persist locally. GPS fixes never enter logs, backups, requests or the asset cache. [Motion processing and drivetrain](../architecture/mobile-model.md)

## Platform acceptance

| Platform | Foreground behavior implemented | Physical test still required |
|---|---|---|
| iPhone Safari | Tap to create/resume Web Audio, request location, show fix or permission state. Stop on visibility loss, pagehide or audio interruption. | First and subsequent permission prompts, actual update rate, sound, incoming call, landscape safe areas, lock/unlock and manual restart. |
| Installed iOS web app | Cached drive launch, same explicit session lifecycle. | Home-screen cold launch without network, permission behavior in the installed app, interruption, lock and restart. |
| Android Chrome | Same foreground policy, scoped manifest and worker. | Install, offline cold launch, real GPS loss/recovery, audio focus, portrait/landscape, lock and restart. |

Browser automation supplies synthetic sensor observations and desktop Chromium with mobile viewports. It cannot certify Safari's audio route, locked-screen delivery, speaker output or physical GNSS accuracy. No real iOS/Android session has been recorded. Phone GPS may degrade even with a fully cached app. On foreground return, use Start engine to begin a fresh session. Bluetooth and car-media routing require a separate test covering media ducking, disconnection and alert audibility under qualified supervision. The phone lab does not establish HELIX feasibility or sub-50 ms pedal response.

For each platform record build, phone model, OS/browser, output route, permission state, fix interval range, stationary jitter, stale fade, recovery, audible changes across all profiles, offline launch, stop, background, lock and restart. Exercise gradual acceleration, cruise and braking as a passenger. Record observations without coordinates, identifying logs or route history. Leave a failed/missing case open with its symptom. [Physical acceptance record #15](https://github.com/dutchdevil-83/tesla-engine-sound-lab/issues/15)

## Native option for background operation

A separate native prototype could host this UI in Capacitor and move both motion and audio processing into platform services. On iOS evaluate Core Location authorization, applicable background modes and an AVAudioSession with interruption and route-change handlers. On Android evaluate a user-started foreground service, notification with Stop, location permissions and audio focus. Gate that work on a confirmed background use case, platform distribution requirements and physical battery, lock and interruption measurements. A WebView wrapper alone cannot establish background acceptance.
