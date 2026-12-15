// Where Crate's releases live. The in-app updater asks GitHub for the latest
// release of this repository and installs its crate.apk.
export const GITHUB_OWNER = 'actrill';
export const GITHUB_REPO = 'Vinyl-Crate';
export const RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
/** The app's own origin on the phone (see capacitor.config.ts → server.hostname). */
export const APP_ID = 'app.crate.vinyl';
