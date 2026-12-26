# BIZMASTER TZ — Jenga APK Halisi (Bila Jina "Chrome")

Mradi huu wa **Capacitor** unatengeneza app halisi ya Android (`BIZMASTER-TZ.apk`) inayotumia **WebView** badala ya Chrome TWA. Matokeo yake:
- Kwenye **Recent Apps**, **App Drawer**, na **Settings → Apps** zote zinasoma **`BIZMASTER TZ`** (hakuna jina `Chrome`).
- Inafunguka **full-screen** na icon yako ya **BIZMASTER TZ**.
- Ina ruhusa ya kamera kwa **Barcode Scanner**.
- Kila update unayofanya na ku-**Publish** kwenye tovuti yako inaonekana moja kwa moja ndani ya app bila kupakua APK mpya.

## Hatua 3 (Bure kabisa kupitia GitHub Actions)

1. **Weka mradi kwenye GitHub** (tumia kitufe cha **GitHub** ndani ya AI Studio).
2. Kwenye repo yako ya GitHub, nenda tab ya **Actions** → chagua **Build BIZMASTER TZ Android APK** → bonyeza **Run workflow**.
3. Weka **link yako rasmi iliyochapishwa** (`https://...`) → bonyeza **Run workflow** → subiri kama dakika 3–5 → pakua **`BIZMASTER-TZ-APK`** (ndani yake kuna `BIZMASTER-TZ.apk`).

## Angalizo Muhimu Kuhusu Kuingia (Login)
- Kuingia kwa **Barua Pepe & Nenosiri (Email/Password)** kunafanya kazi moja kwa moja ndani ya APK hii ya WebView.
- Google inazuia dirisha la **Google Sign-In (popup)** ndani ya Android WebView ya kawaida; kwa watumiaji wa APK hii ni bora kutumia **Barua Pepe & Nenosiri** (au baadaye kuongeza plugin ya *Google Native Auth* ukitaka Play Store).
