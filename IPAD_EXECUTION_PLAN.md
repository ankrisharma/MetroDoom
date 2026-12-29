# MetroDoom for iPad

## Release target

Ship an installable iPad app through TestFlight first. Treat public App Store submission as a second milestone. Keep the instrument UI, audio code and bundled samples shared with the website. Package them with Capacitor, keep account and sample storage on the existing Vercel API, and use a hosted Mac for Xcode builds. Day-to-day development stays on Windows. [Capacitor for iOS](https://capacitorjs.com/docs/ios) · [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)

The proposed first release supports foreground practice, offline use of the metronome and bundled drums, and online access to account libraries. Background playback, offline account editing and a native audio rewrite would each need a separate estimate. Confirm these assumptions before implementation.

## Execution sequence

| Phase | Work and dependencies | Exit condition |
| --- | --- | --- |
| 1. Establish a baseline on Windows | Capture the working deployment source in version control, including the Vercel entry point, build script and lockfile. Exclude local secrets and databases. Configure a staging Vercel environment with its own database. Record current web behavior using a test account with a saved pattern and sampler kit. | A clean checkout builds, and the test account can save and reload both items on staging. |
| 2. Get the first build onto an iPad | In parallel with phase 1, arrange access to a physical iPad, enroll or confirm Apple Developer Program membership, register a bundle ID and create the App Store Connect record. Choose a supported Capacitor, Node, Xcode and deployment-target combination based on the oldest intended iPad and Apple's upload requirements. Create a minimal iPad target and commit the native project. | A signed internal TestFlight build installs on the test iPad and launches the bundled metronome. |
| 3. Prove audio and account access | Using that build and staging, test metronome timing, simultaneous pad taps, tuner input and a microphone recording. Prove sign-in, authenticated binary upload, playback and session restoration after closing the app. Capture device model, OS, route and measured results. | Both an audio round trip and an account round trip succeed on hardware. Resolve failures before porting remaining screens. |
| 4. Complete instrument and account flows | Share the client changes described below. Add portrait, landscape and narrow multitasking layouts, safe-area spacing, touch-sized controls, accessible labels and a usable sign-in form with the onscreen keyboard open. Add permission-denied and disconnected states. | All instruments work in both orientations. A returning user can open a web-created kit, edit it on iPad and see the acknowledged revision on the web. |
| 5. Qualify the beta | Run the device checklist below on the oldest supported configuration and a current iPadOS configuration. Distribute a release candidate through TestFlight, collect device-specific feedback and repeat failed checks. | Hardware, account integrity and website regression checks pass on the candidate build. Record the tested commit and build number. |
| 6. Submit for public release | Prepare iPad screenshots, icon, description, support and privacy URLs, privacy disclosures and review instructions. Provide a working review account for cloud features. Verify in-app account deletion if registration is enabled. Describe offline practice, recording and Files import in the review notes. | The production-configured archive passes internal smoke testing, then the owner submits it in App Store Connect and monitors review. |

Apple lists standard program membership at USD 99 per year or local equivalent. Allow separately for hosted macOS usage, device access and any staging service charges. Enrollment and review add calendar time. [Apple Developer Program](https://developer.apple.com/programs/whats-included/) · [TestFlight](https://developer.apple.com/testflight/) · [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) · [Apple submission requirements](https://developer.apple.com/news/upcoming-requirements/)

## Changes specific to this repository

- **Build and navigation.** The current Vercel build copies scripts, styles and samples while the server serves the HTML and redirects unauthenticated visitors. Add a mobile build directory containing index.html, signin.html and the shared assets. Point Capacitor's webDir there. Implement local launch, sign-in and sign-out navigation. On first offline launch, initialize the bundled instruments without waiting for an account snapshot.
- **Sessions and sync.** account.js, signin.js and sampler.js currently call relative API URLs. Centralize those calls and select the HTTPS backend per build. For the mobile proof, use a native HTTP transport with a persistent cookie store and keep the existing server-issued session. Verify JSON, raw audio bytes, expiry, logout and cold restart on device before adopting the transport. Load bundled WAVs locally. Preserve revision checks, account switching and the existing browser-save import. An iPad installation can retrieve acknowledged server saves after sign-in. Browser-only saves first need to sync from their original browser.
- **Audio.** app.js and sampler.js use Web Audio, and both tuner and sampler request microphone input. Add the iOS microphone purpose string and request access when the player opens an input feature. Confirm the recorder's actual output can be decoded, trimmed, uploaded and replayed. Stop microphone tracks on exit. If hardware tests show timing or audio-route failures, isolate the failing playback, recording or audio-session code behind a small native bridge and rerun the same measurements.
- **Privacy and deletion.** Tuner input is processed locally. Saving a sampler kit can send recorded or imported audio to the backend. Explain this distinction at save time and reflect actual retention in the privacy policy. Exercise deletion on staging with a populated account and verify removal of its sessions, saved records and audio.

## Build and release from Windows

1. Run the web smoke checks and mobile asset build locally. Push the feature branch to GitHub. Pin dependency versions and keep the native target, signing configuration references and workflow in the repository.
2. On pull requests, run a macOS workflow that selects the pinned Xcode version, installs dependencies with npm ci, generates mobile assets, runs Capacitor sync and compiles for an iPad simulator. Run a launch test so a missing HTML entry point fails CI.
3. On an authorized release tag or manual dispatch, use a protected release environment. Load the distribution certificate and provisioning profile into a temporary runner keychain, archive with xcodebuild, export the signed app and upload to App Store Connect with a scoped API key. Store credentials in CI secrets. Give each upload a unique build number.
4. Install the processed build using TestFlight on the iPad. Use staging during development and verify the production API configuration on the final candidate. Track the backend revision alongside the app build and keep the API compatible with installed versions during rollout.

## Device acceptance checklist

- **Timing and touch.** Run a five-minute click test at 60 and 180 BPM while editing a drum pattern. Capture the output and compare inter-click intervals with the expected beat length. Agree on a jitter tolerance after the first hardware baseline. Require zero dropped or doubled beats. Trigger two sampler pads together and check attack, release and stuck notes.
- **Audio lifecycle.** Test built-in speakers, available headphones, microphone grant and denial, a route change, screen lock and foreground return. For the proposed foreground release, confirm that returning to practice cannot start two clocks or leave the microphone active.
- **Persistence.** Import a file through Files, record a take, trim, save and reopen after a cold start. Interrupt an upload and retry. Edit the same pattern from the web and iPad and confirm stale changes produce a visible conflict. Sign out and switch accounts. Verify each account sees only its own recordings.
- **Offline and layout.** Launch in airplane mode on a fresh installation, start the metronome and play bundled drums. Reconnect and sign in. Check portrait, landscape, narrow window, VoiceOver labels and keyboard dismissal on the device.

## Effort estimate

Allow roughly 2–4 engineering weeks for one developer to reach an internal beta with the proposed scope, assuming the existing audio engine and native session transport pass the hardware proof. Start enrollment and device access on day one. Re-estimate after phase 3 if audio requires native work. Public review time is additional.
