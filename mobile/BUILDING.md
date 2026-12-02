# Building the Android App (APK & Play Store AAB)

This project is configured for Expo Go testing and Expo EAS cloud builds — no local Android Studio, Android SDK, or Gradle setup is required.

## Prerequisites
- Expo account (expo.dev): `npm i -g eas-cli && eas login`
- Backend API running and reachable from your phone (LAN IP for local testing, HTTPS URL for cloud APK/AAB builds)

## 1. Local Development with Expo Go
1. Start the backend API:
   ```bash
   cd backend
   npm run dev
   ```
2. Start Expo:
   ```bash
   cd mobile
   npx expo start
   ```
3. Scan the QR code with Expo Go on Android. In Expo Go, `API_URL` automatically resolves to your computer's Metro host IP on port `4000` unless `EXPO_PUBLIC_API_URL` is set.

## 2. First-time EAS Setup
```bash
cd mobile
eas init
```

## 3. Cloud Build: Installable Android APK (Testing / Sideload)
```bash
cd mobile
EXPO_PUBLIC_API_URL=https://your-api.example.com eas build --profile preview --platform android
```
EAS builds the `.apk` in the cloud and provides a download link you can install directly on any Android phone.

## 4. Cloud Build: Production Android AAB (Google Play Store)
```bash
cd mobile
EXPO_PUBLIC_API_URL=https://your-api.example.com eas build --profile production --platform android
```
Produces a signed `.aab` bundle (`buildType: "app-bundle"`) ready for Google Play Console upload.
