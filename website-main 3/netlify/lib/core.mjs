// Shared helpers for the card tracking functions.
// One "org" per site today; the ORG block is the only place to change when this
// becomes a multi-company product (each company gets its own id and stores).
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const ORG = {
  id: "rkr",
  name: "RKR Business Consulting",
  site: "https://rkrbusinessconsulting.com",
  book: "https://rkrbusinessconsulting.com/#contact"
};

// Members that exist without being added in the dashboard.
export const DEFAULT_TEAM = {
  rachelle: {
    slug: "rachelle",
    name: "Rachelle Khoury",
    title: "Founder & Fractional COO",
    phone: "+14078498985",
    email: "rachelle@rkrbusinessconsulting.com",
    linkedin: "https://www.linkedin.com/in/rachelle-khourybc/",
    photo: "rachelle",
    owner: true,
    active: true
  },
  christian: {
    slug: "christian",
    name: "Christian Panier",
    title: "Director of Business Development",
    phone: "+12039790136",
    email: "development@rkrbusinessconsulting.com",
    linkedin: "",
    photo: "",
    active: true
  }
};

export const eventStore = () => getStore({ name: `${ORG.id}-events`, consistency: "strong" });
export const teamStore = () => getStore({ name: `${ORG.id}-team`, consistency: "strong" });

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const slugify = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
export const clean = (v, n = 200) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);

export const PUBLIC_FIELDS = ["slug", "name", "title", "phone", "email", "linkedin", "photo"];
export const publicMember = m => Object.fromEntries(PUBLIC_FIELDS.map(k => [k, m[k] || ""]));

export async function getMember(slug) {
  if (!SLUG.test(slug || "")) return null;
  const stored = await teamStore().get(slug, { type: "json" });
  const m = stored ? { ...(DEFAULT_TEAM[slug] || {}), ...stored } : DEFAULT_TEAM[slug];
  return m && m.active !== false ? m : null;
}

export async function listMembers() {
  const store = teamStore();
  const { blobs } = await store.list();
  const out = { ...DEFAULT_TEAM };
  await Promise.all(blobs.map(async b => {
    const m = await store.get(b.key, { type: "json" });
    if (m) out[m.slug] = { ...(DEFAULT_TEAM[m.slug] || {}), ...m };
  }));
  return Object.values(out).filter(m => m.active !== false)
    .sort((a, b) => (b.owner ? 1 : 0) - (a.owner ? 1 : 0) || a.name.localeCompare(b.name));
}

export function device(ua = "") {
  const u = ua.toLowerCase();
  if (/iphone|ipod/.test(u)) return "iPhone";
  if (/ipad/.test(u)) return "iPad";
  if (/android/.test(u)) return "Android";
  if (/macintosh|windows|linux|cros/.test(u)) return "Desktop";
  return "Other";
}
export function browser(ua = "") {
  if (/edg\//i.test(ua)) return "Edge";
  if (/crios|chrome/i.test(ua)) return "Chrome";
  if (/fxios|firefox/i.test(ua)) return "Firefox";
  if (/safari/i.test(ua)) return "Safari";
  return "Other";
}
// City-level location from Netlify's edge. No IP address is stored.
export function geo(context) {
  const g = (context && context.geo) || {};
  return { city: g.city || "", region: (g.subdivision && (g.subdivision.code || g.subdivision.name)) || "", country: (g.country && g.country.code) || "" };
}

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function logEvent(rec) {
  const now = new Date();
  const id = `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
  const full = { id, ts: now.toISOString(), org: ORG.id, ...rec };
  await eventStore().setJSON(`ev/${now.toISOString().slice(0, 10)}/${id}`, full);
  return full;
}

const vEsc = v => String(v || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
export function vcard(m, eventName) {
  const parts = String(m.name || "").trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop() : "";
  const first = parts.join(" ");
  const note = (eventName ? `Met at ${eventName}. ` : "") + `Ask about a free 30-minute consultation: ${ORG.book}`;
  return [
    "BEGIN:VCARD", "VERSION:3.0",
    `N:${vEsc(last)};${vEsc(first)};;;`, `FN:${vEsc(m.name)}`,
    `ORG:${vEsc(ORG.name)}`, m.title ? `TITLE:${vEsc(m.title)}` : "",
    m.phone ? `TEL;TYPE=WORK,VOICE:${m.phone}` : "",
    m.email ? `EMAIL;TYPE=WORK,INTERNET:${m.email}` : "",
    `item1.URL:${ORG.site}`, "item1.X-ABLabel:Website",
    `item2.URL:${ORG.book}`, "item2.X-ABLabel:Book a free consultation",
    m.linkedin ? `X-SOCIALPROFILE;TYPE=linkedin:${m.linkedin}` : "",
    m.linkedin ? `item3.URL:${m.linkedin}` : "", m.linkedin ? "item3.X-ABLabel:LinkedIn" : "",
    `NOTE:${vEsc(note)}`,
    "END:VCARD"
  ].filter(Boolean).join("\r\n") + "\r\n";
}

const digest = s => createHash("sha256").update(String(s)).digest();
export function passcodeOk(given) {
  const pass = Netlify.env.get("DASHBOARD_PASSCODE");
  if (!pass) return null; // not configured
  return timingSafeEqual(digest(given || ""), digest(pass));
}
