// Where Crate's releases live. The in-app updater asks GitHub for the latest
// release of this repository and installs its crate.apk.
export const GITHUB_OWNER = 'actrill';
export const GITHUB_REPO = 'Vinyl-Crate';
export const RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
/** The app's own origin on the phone (see capacitor.config.ts → server.hostname). */
export const APP_ID = 'app.crate.vinyl';

/**
 * Identifies Crate to MusicBrainz and Wikidata, which ask every client for a
 * descriptive User-Agent with a way to get in touch (the project page).
 */
export const LOOKUP_USER_AGENT = `CrateVinylApp/${(import.meta.env.VITE_APP_VERSION as string | undefined) ?? '1.1'} ( https://github.com/${GITHUB_OWNER}/${GITHUB_REPO} )`;
