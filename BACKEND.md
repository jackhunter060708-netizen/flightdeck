# FlightDeck EFB — install & chart backend

## 1. Host the app (needed for live GPS, offline mode and SimBrief fetch)
1. Install the Firebase CLI on a computer: `npm install -g firebase-tools`, then `firebase login`.
2. In the Firebase console create a project (or reuse an existing one).
3. In this folder run `firebase use --add` and pick the project, then `firebase deploy`.
4. On the iPad open `https://<project>.web.app` in Safari → Share → **Add to Home Screen**. Open it once online and allow Location.

Any static HTTPS host works too (Netlify Drop, GitHub Pages) if you only want local chart storage.

## 2. Cloud chart library (optional — share uploaded charts between devices)
1. Firebase console → **Authentication** → Sign-in method → enable **Email/Password**.
2. **Firestore Database** → Create database (production mode).
3. **Storage** → Get started.
4. `firebase deploy --only firestore:rules,storage` (rules in this folder: signed-in users can read and upload).
5. Allow the app to download chart files from Storage (CORS), once, using Google Cloud SDK:
   `gsutil cors set cors.json gs://<your-bucket>` (bucket name is shown on the Storage page, e.g. `<project>.appspot.com`).
6. Project settings → General → **Your apps** → add a Web app → copy the `firebaseConfig` snippet.
7. In FlightDeck: **Chart manager** → paste the config → **Save config** → **Create account** (first time) or **Sign in**.
8. Upload with **Store on: Cloud + this device**. On other iPads sign in and tap **Download all for offline**.

To make uploads admin-only, edit the write rules in `firestore.rules` / `storage.rules` to check your email.

## 3. Real charts
You can upload any PDF or image. Official Australian charts (DAP) are published free by Airservices Australia
(airservicesaustralia.com → AIP → DAP) for personal use; their file names (e.g. `BCGAD01-…pdf`) are recognised and
filed automatically (AD = airport chart, GN/IL/VO/ND = approaches, NA/DA = reference). Open a chart and use
**⌖ Georef** (tap two known points, e.g. both runway thresholds) so your aircraft appears on it.

## 4. World airport database
Settings → **Download world database** pulls OurAirports open data (public domain) and stores it on the device.

Training use only — never use for real-world navigation.
