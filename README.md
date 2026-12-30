# Expense Manager app

One React Native app for Android, iOS and the web. The API is in `../expense-backend`.

## Which server the app uses

`src/config` holds the settings of each server, and `src/config/index.ts` picks one. The app is built for one of them.

| | Server | Settings |
| --- | --- | --- |
| `dev` | The test server | `environments/development.ts` |
| `prod` | The real server | `environments/production.ts` |

Both files list every setting, and `types.ts` says what each one does. Only `API_BASE_URL` is required. It needs an `https://` address. The Nexus and support settings can stay empty when the API already has them.

While the dev address is empty, dev uses the API on this computer. After that, ask for this computer with `npm run web:local` or `-Local`. A prod build stops while its address is empty.

## Commands

| What you want | Command |
| --- | --- |
| Web app with the dev server | `npm run web` |
| Web app with the API on this computer | `npm run web:local` |
| Finished web files for prod, or for dev | `npm run build:web`, `npm run build:web:dev` |
| An APK to test on a phone | `scripts\build-test-apk.cmd` (asks which server) |
| The app on a connected phone while you change code | `scripts\run-android-device.cmd` |
| The file for Google Play | `scripts\build-playstore-aab.cmd` |

You can double-click the `.cmd` files. The options are at the top of each `.ps1` file. For example, `scripts\build-test-apk.cmd -AppEnv dev -Install` builds for dev and installs on the connected phone.

- Finished files go to `builds\`, with the server and version in the name.
- Dev builds are called "Expense (dev)". They install next to the real app and keep their own data.
- **An APK that uses this computer** needs the phone on the same Wi-Fi and `npm run dev` running in `expense-backend`. If the phone cannot connect, allow Node.js through Windows Firewall on private networks. If this computer's address changes, build again.
- After each build the script opens the file and checks that it holds this build's code and the right address.

## Upload key

Google Play needs every version signed with the same key. Without one, test APKs still work, but the Google Play script stops.

Make it once, keep a copy somewhere safe, and never put it in git:

```
keytool -genkeypair -v -storetype PKCS12 -keystore expense-upload.jks -alias expense -keyalg RSA -keysize 2048 -validity 10000
```

Then add these to `gradle.properties` in the `.gradle` folder of your user account:

```
EXPENSE_UPLOAD_STORE_FILE=D:/path/to/expense-upload.jks
EXPENSE_UPLOAD_STORE_PASSWORD=...
EXPENSE_UPLOAD_KEY_ALIAS=expense
EXPENSE_UPLOAD_KEY_PASSWORD=...
```

Test APKs are then signed with this key too. A phone that has an older test APK must remove it first.
