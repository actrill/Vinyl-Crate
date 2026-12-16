import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { HttpResponse } from './transport';

// Plain JSON GET for the non-Discogs services (GitHub, MusicBrainz, Wikidata,
// iTunes, YouTube Data API). On the phone requests go through native HTTP, so
// CORS never applies and a User-Agent can be set. In the desktop browser they
// go through the Vite dev proxy at /ext/<host>/… (see vite.config.ts).

const native = Capacitor.isNativePlatform();

export const DEV_PROXY_HOSTS = ['api.github.com', 'musicbrainz.org', 'www.wikidata.org', 'itunes.apple.com', 'www.googleapis.com', 'coverartarchive.org'];

function lower(h: Record<string, string> | Headers | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h) return out;
  if (h instanceof Headers) h.forEach((v, k) => (out[k.toLowerCase()] = v));
  else for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = String(v);
  return out;
}

function devUrl(url: string): string {
  const u = new URL(url);
  return DEV_PROXY_HOSTS.includes(u.host) ? `/ext/${u.host}${u.pathname}${u.search}` : url;
}

export async function httpGetJson<T = unknown>(url: string, headers: Record<string, string> = {}, timeoutMs = 20000): Promise<HttpResponse<T>> {
  if (native) {
    const res = await CapacitorHttp.get({ url, headers, responseType: 'json', connectTimeout: timeoutMs, readTimeout: timeoutMs });
    let data: unknown = res.data;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { /* text */ } }
    return { status: res.status, headers: lower(res.headers), data: data as T };
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // Browsers refuse to set User-Agent; the dev proxy adds it.
    const { 'User-Agent': _ua, ...rest } = headers;
    const res = await fetch(devUrl(url), { headers: rest, signal: ctl.signal });
    const text = await res.text();
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* text */ }
    return { status: res.status, headers: lower(res.headers), data: data as T };
  } finally {
    clearTimeout(t);
  }
}
