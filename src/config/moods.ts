// Moods for Listening Sessions.
//
// A mood is a set of rules over Discogs metadata. A record has a mood when ANY
// rule matches (styles, genres, words in its folder name, title or format
// notes, or a year range). A record can have several moods. Matching ignores
// case. "Any mood" is always available and never requires a match.
//
// You can change which styles belong to which mood in Settings → Moods;
// those edits are saved on the phone and override the `styles` lists here.
// Everything else (genres, keywords, years) is set only in this file.

export interface MoodDefinition {
  id: string;
  label: string;
  /** Discogs styles, e.g. "Hard Bop". Editable in Settings. */
  styles: string[];
  /** Discogs genres, e.g. "Classical". */
  genres?: string[];
  /** Words in the name of the Discogs folder the record is in. */
  folderKeywords?: string[];
  /** Words in the release title (useful for holiday records). */
  titleKeywords?: string[];
  /** Words in the format descriptions or free-text format notes. */
  formatKeywords?: string[];
  /** Original-release year range, inclusive. */
  years?: [from: number, to: number];
}

export const MOODS: MoodDefinition[] = [
  {
    id: 'late-night',
    label: 'Late night & mellow',
    styles: ['Cool Jazz', 'Bossa Nova', 'Ballad', 'Easy Listening', 'Vocal', 'Chamber Jazz'],
  },
  {
    id: 'upbeat',
    label: 'Upbeat & swinging',
    styles: ['Swing', 'Big Band', 'Bop', 'Hard Bop', 'Soul-Jazz', 'Latin Jazz', 'Dixieland'],
  },
  {
    id: 'deep',
    label: 'Deep listening',
    styles: ['Modal', 'Post Bop', 'Avant-garde Jazz', 'Avantgarde', 'Free Jazz', 'Spiritual Jazz', 'Third Stream'],
  },
  {
    id: 'groove',
    label: 'Groove',
    styles: ['Soul-Jazz', 'Jazz-Funk', 'Fusion', 'Funk', 'Soul'],
    genres: ['Funk / Soul'],
  },
  {
    id: 'vocals',
    label: 'Vocals',
    styles: ['Vocal', 'Pop Vocal', 'Doo Wop', 'Musical'],
    // Vocal groups are usually filed in a folder with "vocal" in its name.
    folderKeywords: ['vocal'],
  },
  {
    id: 'classical',
    label: 'Classical',
    styles: [],
    genres: ['Classical'],
    folderKeywords: ['classical'],
  },
  {
    id: 'holiday',
    label: 'Holiday',
    styles: ['Holiday', 'Christmas'],
    genres: ['Holiday'],
    folderKeywords: ['holiday', 'christmas'],
    titleKeywords: ['christmas', 'holiday', 'xmas', 'noel', 'navidad', 'santa', 'sleigh', 'winter wonderland'],
  },
];

/** Style lists edited in Settings, keyed by mood id. */
export type MoodStyleOverrides = Record<string, string[]>;
