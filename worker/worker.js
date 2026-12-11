// Atin's Place payments. Secret needed in Cloudflare: STRIPE_SECRET_KEY. Cron trigger: 7 * * * *
const SITE = "https://studio.atin.co.uk";
const PAGE = SITE + "/hackney-studio/";
const RATES = { weeknight: 125, weekend: 160, winterWeeknight: 100, summerWeeknight: 138, summerWeekend: 176 };
const CLEANING = 50, EXTRA_GUEST = 20, MIN_NIGHTS = 2, DEPOSIT = 500, DAY = 864e5;

const day = s => Date.parse(s + "T00:00:00Z");
const iso = t => new Date(t).toISOString().slice(0, 10);
const londonToday = () => day(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date()));

export function quote({ start, end, guests, code }, prices, busy, today) {
  const a = day(start), b = day(end), g = Number(guests);
  const n = Math.round((b - a) / DAY);
  if (!(n > 0 && n <= 31 && a >= today && iso(a) === start && iso(b) === end && [1, 2, 3, 4].includes(g))) throw new Error("Please check your dates.");
  const lines = prices.trim().split("\n"), p0 = day(lines[0].trim()), list = lines[1].split(",").map(Number);
  const friend = btoa(String(code || "").trim().toUpperCase()) === "TUFURVM=";
  let rooms = 0, minN = MIN_NIGHTS;
  for (let t = a; t < b; t += DAY) {
    if (busy.includes(iso(t))) throw new Error("Sorry, some of those nights are booked.");
    const d = new Date(t), mo = d.getUTCMonth() + 1, md = iso(t).slice(5), wk = d.getUTCDay() === 5 || d.getUTCDay() === 6;
    const nye = md >= "12-30" || md <= "01-01";
    if (nye) minN = 3;
    const v = list[Math.round((t - p0) / DAY)];
    let base = mo === 7 || mo === 8 ? (wk ? RATES.summerWeekend : RATES.summerWeeknight)
      : mo >= 11 || mo <= 2 ? (wk ? RATES.weekend : RATES.winterWeeknight) : (wk ? RATES.weekend : RATES.weeknight);
    if (nye) base = Math.round(base * 1.5);
    const direct = v > 0 ? Math.round(v * 0.855) : Math.round(base * 0.855);
    const airbnb = v > 0 ? Math.round(v * 0.9) : Math.round(direct / 0.95);
    rooms += friend ? Math.round(airbnb * 0.8) : direct;
  }
  if (n < minN) throw new Error(`Minimum stay for these dates is ${minN} nights.`);
  const lead = Math.round((a - today) / DAY);
  const disc = Math.round(rooms * (lead <= 3 || n >= 7 ? 0.1 : 0));
  return { n, g, friend, total: rooms - disc + CLEANING + Math.max(0, g - 1) * EXTRA_GUEST * n };
}

async function stripe(env, path, params, idem) {
  const headers = { Authorization: "Bearer " + env.STRIPE_SECRET_KEY };
  if (idem) headers["Idempotency-Key"] = idem;
  const r = await fetch("https://api.stripe.com/v1/" + path, params
    ? { method: "POST", headers, body: new URLSearchParams(params) } : { headers });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || "Stripe error");
  return j;
}

async function file(name) {
  const r = await fetch(PAGE + name + "?" + Date.now(), { cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error("Couldn't check availability.");
  return r.text();
}

async function checkout(req, env) {
  const q = await req.json();
  const [prices, busyText] = await Promise.all([file("prices.txt"), file("busy.json")]);
  const x = quote(q, prices, JSON.parse(busyText).busy || [], londonToday());
  const cut = (s, n) => String(s || "").slice(0, n);
  const meta = { arrive: q.start, depart: q.end, guests: String(x.g), name: cut(q.name, 100), phone: cut(q.phone, 40), note: cut(q.note, 400), code: x.friend ? "friend" : "" };
  const params = {
    mode: "payment", customer_creation: "always", customer_email: cut(q.email, 200),
    "allowed_payment_method_types[0]": "card",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "gbp",
    "line_items[0][price_data][unit_amount]": String(x.total * 100),
    "line_items[0][price_data][product_data][name]": `Atin's Place, ${q.start} to ${q.end} (${x.n} nights, ${x.g} guests)`,
    "payment_intent_data[setup_future_usage]": "off_session",
    "payment_intent_data[capture_method]": "manual",
    "phone_number_collection[enabled]": "true",
    "payment_intent_data[description]": `Stay ${q.start} to ${q.end} - ${meta.name}`,
    "custom_text[submit][message]": `Your card is only authorised now, not charged. Atin will call you (voice or video) before confirming. If he can't confirm, the hold is released and you pay nothing. Once confirmed, the booking is non-refundable. A £${DEPOSIT} refundable deposit is held (not charged) on your arrival day. Smoking (inside or out; vaping outside only) or guests not on the booking mean losing some or all of it.`,
    success_url: PAGE + "?paid=1", cancel_url: PAGE + "#book",
  };
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    params[`payment_intent_data[metadata][${k}]`] = v;
  }
  return (await stripe(env, "checkout/sessions", params)).url;
}

// Places the deposit hold on arrival day and releases it two days after departure.
// To keep any of it, capture the hold in the Stripe dashboard before then.
export async function deposits(env, today = londonToday()) {
  let after = "";
  for (let page = 0; page < 10; page++) {
    const list = await stripe(env, "checkout/sessions?limit=100&status=complete" + (after && "&starting_after=" + after));
    for (const s of list.data) {
      const m = s.metadata || {};
      if (!m.arrive || !s.customer) continue;
      const arrive = day(m.arrive), release = day(m.depart) + 2 * DAY;
      if (today < arrive || today > release + 7 * DAY) continue;
      try {
        const pis = (await stripe(env, `payment_intents?customer=${s.customer}&limit=20`)).data;
        const hold = pis.find(p => p.metadata?.hold_for === s.id);
        if (hold) {
          if (today >= release && hold.status === "requires_capture") await stripe(env, `payment_intents/${hold.id}/cancel`, {});
          continue;
        }
        if (today >= day(m.depart)) continue;
        const stay = await stripe(env, `payment_intents/${s.payment_intent}`);
        if (stay.status !== "succeeded") continue; // not confirmed by Atin yet
        await stripe(env, "payment_intents", {
          amount: String(DEPOSIT * 100), currency: "gbp", customer: s.customer, payment_method: stay.payment_method,
          off_session: "true", confirm: "true", capture_method: "manual",
          description: `Deposit hold ${m.arrive} to ${m.depart} - ${m.name}`, "metadata[hold_for]": s.id,
        }, "hold-" + s.id);
      } catch (e) { console.log("deposit", s.id, e.message); }
    }
    if (!list.has_more) break;
    after = list.data.at(-1).id;
  }
}

export default {
  async fetch(req, env) {
    const cors = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || req.headers.get("Origin") !== SITE) return new Response("Atin's Place payments", { headers: cors });
    try { return Response.json({ url: await checkout(req, env) }, { headers: cors }); }
    catch (e) { return Response.json({ error: e.message }, { status: 400, headers: cors }); }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(deposits(env)); },
};
