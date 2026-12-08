// GET /api/vcard?rep=slug&e=Event+name: the member's contact file. Logs a "save".
import { getMember, clean, device, browser, geo, logEvent, vcard } from "../lib/core.mjs";

export default async (req, context) => {
  const q = new URL(req.url).searchParams;
  const rep = clean(q.get("rep"), 40).toLowerCase();
  const m = await getMember(rep);
  if (!m) return new Response("Not found", { status: 404 });
  const eventName = clean(q.get("e"), 60);
  const ua = req.headers.get("user-agent") || "";
  try {
    await logEvent({ type: "save", rep, event: eventName, sid: clean(q.get("sid"), 40), device: device(ua), browser: browser(ua), ...geo(context) });
  } catch (e) { /* never block the contact on logging */ }
  const file = (m.name || "contact").replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, "-") || "contact";
  return new Response(vcard(m, eventName), {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": `inline; filename="${file}.vcf"`,
      "cache-control": "no-store"
    }
  });
};

export const config = { path: "/api/vcard" };
