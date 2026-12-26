# BIZMASTER TZ — Jenga APK Halisi yenye Google Sign-In (Bila Jina "Chrome")

Mradi huu wa **Capacitor** unatengeneza app halisi ya Android (`BIZMASTER-TZ.apk`) yenye:
- Jina **`BIZMASTER TZ`** kila mahali (*Recent Apps*, *App Drawer*, *Settings*).
- **Native Google Sign-In** (inafungua kisanduku cha kuchagua akaunti ya Google moja kwa moja ndani ya app — bila kufungua Chrome).
- **Barcode Scanner** (ruhusa ya kamera).
- Ukurasa wa Kiswahili wa **offline**.

## Hatua ya 1: Jenga APK (na upate SHA-1)
1. Tuma mabadiliko kwenye **GitHub** (kitufe cha **GitHub** ndani ya AI Studio).
2. Kwenye GitHub → **Actions** → **Build BIZMASTER TZ Android APK** → **Run workflow** → weka link yako rasmi (`https://...`).
3. Ikimaliza, fungua hiyo run uone **`SHA-1`** iliyoandikwa kwenye **Summary** (kwa package name `tz.bizmaster.app`).

## Hatua ya 2: Washa Native Google Sign-In (Mara moja tu)
1. Fungua **Firebase Console** (`console.firebase.google.com`) → chagua project **`bizmaster-web`**.
2. Nenda **Project Settings → Your apps → Add app → Android**.
3. Weka:
   - **Android package name:** `tz.bizmaster.app`
   - **Debug signing certificate SHA-1:** bandika ile `SHA-1` kutoka GitHub Actions Summary.
4. Pakua faili la **`google-services.json`**.
5. Kwenye repo yako ya GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   - **Name:** `GOOGLE_SERVICES_JSON`
   - **Secret:** bandika maandishi yote ya `google-services.json`.
6. *(Muhimu kwa SHA-1 isibadilike kila ukijenga)*: Ongeza pia secret `ANDROID_DEBUG_KEYSTORE_B64` (base64 ya `debug.keystore` yako) — au utumie APK uliyoiwekea SHA-1 hiyo hiyo.
7. Run **Build BIZMASTER TZ Android APK** tena na upakue **`BIZMASTER-TZ.apk`**.
