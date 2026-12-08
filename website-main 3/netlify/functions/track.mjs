// POST /api/track: records a scan, contact save, button tap or lead.
import { getMember, clean, SLUG, device, browser, geo, json, logEvent } from "../lib/core.mjs";

const TYPES = new Set(["scan", "save", "lead", "book", "site", "call", "text", "email", "linkedin"]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let b;
  try { b = JSON.parse(await req.text()); } catch { return json({ error: "bad_request" }, 400); }
  if (!b || typeof b !== "object") return json({ error: "bad_request" }, 400);
  if (b.hp) return json({ ok: true }); // bot honeypot

  const type = clean(b.type, 20);
  const rep = clean(b.rep, 40).toLowerCase();
  if (!TYPES.has(type) || !SLUG.test(rep)) return json({ error: "invalid" }, 400);
  if (!(await getMember(rep))) return json({ error: "unknown_rep" }, 404);

  const ua = req.headers.get("user-agent") || "";
  const rec = {
    type, rep,
    event: clean(b.event, 60),
    sid: clean(b.sid, 40),
    lang: clean(b.lang, 10),
    device: device(ua), browser: browser(ua),
    ...geo(context)
  };

  if (type === "lead") {
    const L = b.lead || {};
    const lead = {
      name: clean(L.name, 80), email: clean(L.email, 120).toLowerCase(), phone: clean(L.phone, 40),
      company: clean(L.company, 100), need: clean(L.need, 80), message: clean(L.message, 600)
    };
    if (!lead.name || !(lead.email || lead.phone)) return json({ error: "missing_fields" }, 400);
    if (lead.email && !EMAIL.test(lead.email)) return json({ error: "bad_email" }, 400);
    rec.lead = lead;
    rec.via = clean(b.via, 20); // autofill, picker or typed
  }

  await logEvent(rec);
  return json({ ok: true });
};

export const config = { path: "/api/track" };
