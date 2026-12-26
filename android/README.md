# DNZ AI for Android (development fork)

The Ultron HUD on your phone. It runs in two modes and switches by itself:

- **Linked to your PC**: when the PC answers over Tailscale, the phone uses the PC's
  brain and tools, its Ultron voice, and the same chat history as the PC.
- **Standalone**: away from the PC, the phone answers with free cloud keys (copied from
  your PC when you link, or added on the phone) or with Google's Gemma running on the
  phone itself, and speaks with Android's voice. If one fails, the next one answers. Chats
  are kept on the phone and added to the PC's history the next time it links.

This is a test version: tested in an Android emulator, and run on real Xiaomi, Honor, Samsung, Motorola and Pixel phones. Download the APK from
[Releases](https://github.com/codeWithNitish01/OpenUltron/releases), or see Build.

## Set up without a PC

The first start asks how Ultron should think (later: Settings > **Set up Ultron's brain**):

- **AI key**: the app opens OpenRouter, NVIDIA or Google (free), or Claude or OpenAI (paid);
  you create a key, copy it, and tap **Paste my key**. It is tried before it is saved. With more than one key, Ultron
  switches when one is busy. Google's is the most reliable for photos; on its free plan,
  Google may use what you send to improve its products. A paid AI is never used until you
  switch it on and accept the cost warning.
- **On this phone**: downloads Gemma 4 E2B once (2.5 GB, on Wi-Fi). Private, works offline,
  sees pictures. Best on phones with 6 GB of memory or more.

OmniRoute runs on a PC: link the phone to use it.

## Link your PC (once)

1. Install [Tailscale](https://tailscale.com/download) on the PC and the phone, and sign
   in to the same account on both.
2. On the PC, in a terminal: `tailscale serve --bg 8001` (8001 is Ultron's API port;
   use yours). Only devices on your tailnet can reach it.
3. In the Ultron HUD on the PC: Settings > Phone > **Pair my phone**. It shows a QR code.
4. On the phone, open Ultron: Settings > **Scan the QR code**, and say yes to linking.
   (Or type in the PC address and pairing key shown under the code.)

Tap the core to talk. **Unpair all phones** on the PC locks every phone out at once.

## Security

- The PC answers from off the machine only with the pairing key, on every route.
- Pairing and unpairing work only on the PC itself, never from the phone.
- Linking copies the PC's AI keys (NVIDIA, OpenRouter, Google, Claude, OpenAI, and the
  provider the PC uses) to that phone. Mail, Telegram and calendar secrets are never sent.
- Unpairing stops the phone reaching the PC, but keys already copied stay on it: tap
  **Forget this PC and its AI keys** there, or make new keys if the phone is lost.
- Keys are encrypted with the Android Keystore, stay out of Android backups, and go only to their own AI service.
- Paid keys on the PC are not copied until you switch a paid AI on.
- The app has no remote-control server of its own.

## Instant commands

These work at once, without an AI key or internet: "open WhatsApp", "set an alarm for 7:30 am", "set a
timer for 10 minutes", "pause", "next song", "volume 40", "turn on the flashlight", "what's my battery",
"remind me to call Mom at 5 pm", "open Wi-Fi settings", "call 98765 43210" (you press call). "Play …" needs your music app or YouTube.
Linked to your PC, the PC gets these; add "on my phone" to do them here.

## Without your PC

The phone looks things up itself, with any AI, Gemma too: "weather in Pune", "what's in the news", "search for …",
"who won the match". It also keeps what you tell it: "remember that I park on level 3", "what do you remember",
"forget where I park".

- What you search for goes to DuckDuckGo (or Wikipedia), news topics to Google News, and the city to Open-Meteo.
  Other questions go only to your AI.
- What you asked it to remember stays on the phone and is given to your AI with each question. Passwords, codes
  and card numbers are never kept.

## Pilot

Disabled in this fork's Android security baseline: no accessibility service registration or callable Pilot commands. Native instant commands and voice remain available in principle; build and runtime testing are required. Do not install upstream APKs as DNZ AI. Do not disable Play Protect. Original upstream credits remain in [CREDITS.md](CREDITS.md).

## Build

DNZ AI CI uses JDK 21, Android SDK platform 36, Build Tools 36.0.0, NDK 27.2.12479018 and Rust's aarch64-linux-android target. AGP 9.3.1, Kotlin 2.4.21 and Gradle 9.6.1 are retained. These versions are pinned in Gradle and the CI workflow. The APK is debug-signed for testing only, not a production release.

```
cd frontend && npm run build:tauri
cd ../android && ../frontend/node_modules/.bin/tauri android build --apk --debug --target aarch64
```

The APK lands in `src-tauri/gen/android/app/build/outputs/apk/`.

### Metered network downloads (DNZ AI)

Wi-Fi is the default. The setup screen offers an explicit confirmation for approximately 2.5 GB of metered mobile data, including when the Wi-Fi-only request is waiting. Switching restarts a partial download. Roaming is disabled. Android DownloadManager or carrier limits can still delay the transfer. The pinned model URL and SHA-256 verification are unchanged.

## DNZ Phone Control V1

Turkish whole-sentence commands use existing Android intents and native APIs: open an installed app, flashlight, media volume, battery, timer/alarm requests, dial screen, and web search. Calls require the user's final dial action. No arbitrary screen reading, tapping, messaging, banking or background control. Actual outcomes require device testing. Unsupported or failed Turkish native requests do not fall back to a fabricated AI success.

## Persistent test APK signing

CI requires an owner-controlled key through all five repository Actions secrets: DNZ_KEYSTORE_B64, DNZ_KEYSTORE_PASSWORD, DNZ_KEY_ALIAS, DNZ_KEY_PASSWORD, DNZ_CERT_SHA256 (certificate SHA-256). Generate a dedicated key locally, keep a protected offline backup, and enter secrets only through repository Settings > Secrets and variables > Actions. Never commit the keystore or passwords. Missing secrets, partial configuration or fingerprint mismatch fails the build; no temporary-signed artifact is published. This is still a debug test APK, not a production release; signing alone does not guarantee Play Protect acceptance. A different key cannot update an already-installed APK. Do not delete the old application until model/data migration is planned.

## DNZ Task Engine (first bounded implementation)

Explicit Turkish multi-command requests are validated in full before execution, limited to six native commands, executed in the stated order and stopped on a failed native result or cancellation. Only one Android activity handoff is allowed and it must be last. Example: "Feneri kapat, sesi yüzde 50 yap ve Instagram'ı aç." App matching uses the installed launcher list with normalized Turkish labels and conservative suffix handling, including calculator aliases. No arbitrary cross-app actions, model-generated execution, accessibility service, or new dangerous permissions. Android handoff means request accepted, not guaranteed downstream completion. Real device verification is pending.

## Local Gemma task proposal (experimental, opt-in)

In standalone Turkish Android mode, type "Görev planla: Biraz ışık lazım ve sesi yarıya indir". Gemma runs only locally and proposes a strict JSON list of at most six supported native commands. Nothing executes until the user reviews the displayed plan and types "planı onayla" within 90 seconds. A new request, cancel or interruption discards the pending plan. No arbitrary intents, calls, messages, accessibility, screen taps, credentials, network lookup or cloud fallback in the planner. The model may fail to produce valid JSON; use direct commands then. Device tests are required.

## Local screenshot analysis

Standalone top image button opens Android document picker. Optionally type a question first. A selected image is resized in memory, analyzed only by installed Gemma and not sent to cloud or executed as instructions. No background recording, automatic taps or persistent image cache. Crop sensitive information first. Device testing is pending.


## Private Turkish memory and app handoffs

Use `Hatırla: Kahveyi sade severim`, `Hafızamı göster`, `Hafızadan sil: Kahveyi sade severim`, `Tüm hafızamı sil` (delete commands typed), `Hafızamdan cevapla: Ne severim?`. Notes use separate Android Keystore AES-GCM storage and a local-only explicit answer path, no cloud fallback or shared model history. Upstream English memory is separate. Do not save secrets; common sensitive patterns are rejected. Device tests pending.

Use `Haritalarda Taksim ara`, `SMS taslağı: 05551234567 | Merhaba`, `Paylaşım taslağı: Merhaba`. Android opens the corresponding activity or system chooser. The user reviews and sends, no automatic message sending or extra permissions. No arbitrary cross-app taps.


## Separate experimental Screen LAB

Debug application id com.ultron.phone.screenlab, separate from the stable app. No changes to the stable branch permission policy. Explicitly type "Ekran kontrolü ayarları" to open Android settings and grant the service only if Android allows it. Do not bypass Play Protect or restricted settings. Type "Ekran hesabı: 12+34=" to arm a 30-second local calculator-only session. It reads currently visible calculator keys and shows a native overlay. Confirm using the overlay button, not the model. Each key is matched uniquely and clicked with AccessibilityNodeInfo.ACTION_CLICK. Stop on app switch, lock, timeout, ambiguous key or failure. Stop button always visible during the target session. No general screen capture, typing, arbitrary app control, background collection, cloud data, or gestures. If the calculator uses inaccessible custom views, it refuses rather than guessing. This is a proof of concept, not full autonomous phone control. Device testing required.


## Guided Screen LAB v2

Typed commands: `Ekran görevi: LAB yaz | Merhaba`, `Ekran görevi: LAB kaydır`, `Ekran görevi: Instagram profil`, `Ekran görevi: Instagram ara | CNC`, `Ekran görevi: YouTube ara | CNC`, `Ekran görevi: YouTube kaydır`, `Ekran görevi: Instagram > YouTube`. `Ekran AI:` instead requests the installed local Gemma to choose a token from currently visible authorized options. Each step needs the native overlay approval and is checked again immediately before execution. No search submission, messaging, likes, purchases, credential entry or unrestricted clicking; external app UI IDs may differ and cause safe refusal. The model sees only a goal category and allowed operation tokens, not actual screen text. Session expires after 120 seconds, stops on lock or unexpected app switch. Local test screen is non-exported. Real-device verification still required.
