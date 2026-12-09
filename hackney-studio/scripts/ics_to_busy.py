"""Turn the Airbnb iCal feed into busy.json: a list of booked nights (YYYY-MM-DD).
Airbnb's DTEND is the checkout day, so nights run DTSTART .. DTEND-1."""
import json, os, re, sys, urllib.request
from datetime import date, datetime, timedelta, timezone

url = os.environ.get("ICAL_URL")
if not url:
    sys.exit("ICAL_URL secret is not set")

req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
text = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
text = re.sub(r"\r?\n[ \t]", "", text)  # unfold long lines

def d(v):
    v = v.strip()[:8]
    return date(int(v[:4]), int(v[4:6]), int(v[6:8]))

busy = set()
for ev in text.split("BEGIN:VEVENT")[1:]:
    s = re.search(r"^DTSTART[^:]*:(\S+)", ev, re.M)
    e = re.search(r"^DTEND[^:]*:(\S+)", ev, re.M)
    if not s:
        continue
    start = d(s.group(1))
    end = d(e.group(1)) if e else start + timedelta(days=1)
    n = start
    while n < end:
        busy.add(n.isoformat())
        n += timedelta(days=1)

if not text.strip().startswith("BEGIN:VCALENDAR"):
    sys.exit("Feed did not look like a calendar - leaving busy.json alone")

today = date.today().isoformat()
out = {
    "updated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
    "busy": sorted(x for x in busy if x >= today),
}
with open("busy.json", "w") as f:
    json.dump(out, f, indent=0)
print(f"{len(out['busy'])} booked nights")
