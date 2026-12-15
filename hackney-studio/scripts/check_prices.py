"""Weekly online check of the direct-booking site's data. Needs no computer or browser.

Checks:
1. busy.json (availability from the Airbnb calendar link) updated in the last 12 hours.
2. Every bookable night in the next 12 months has an Airbnb price in prices.txt
   (otherwise the site falls back to its own rate rules for that night).
3. prices.txt was copied from Airbnb in the last 90 days (a reminder only: the file
   stays correct until prices are changed on Airbnb).

Writes a short report to check_report.md and exits 1 if anything needs attention.
"""
import json, sys
from datetime import date, datetime, timedelta, timezone

problems, notes = [], []
today = date.today()

busy = json.load(open("busy.json"))
updated = datetime.fromisoformat(busy["updated"])
age_h = (datetime.now(timezone.utc) - updated).total_seconds() / 3600
booked = set(busy.get("busy", []))
if age_h > 12:
    problems.append(f"Availability hasn't updated for {age_h:.0f} hours (last {updated:%d %b %H:%M} UTC). "
                    "Check the 'Update availability from Airbnb' job under Actions; the Airbnb calendar link may have changed.")

lines = open("prices.txt").read().split("\n")
start = date.fromisoformat(lines[0].strip())
prices = [int(x) for x in lines[1].split(",")]
age_d = (today - start).days

missing = []
for i in range(365):
    d = today + timedelta(i)
    if d.isoformat() in booked:
        continue
    j = (d - start).days
    if not (0 <= j < len(prices)) or prices[j] <= 0:
        missing.append(d)
if missing:
    shown = ", ".join(d.strftime("%a %d %b %Y") for d in missing[:8]) + (" and more" if len(missing) > 8 else "")
    problems.append(f"{len(missing)} bookable nights in the next 12 months have no Airbnb price, so the site uses its "
                    f"fallback rates for them: {shown}. Ask Claude to run the website price update from Airbnb.")

if age_d > 90:
    problems.append(f"Prices were last copied from Airbnb {age_d} days ago ({start:%d %b %Y}). "
                    "If you've changed prices on Airbnb since, ask Claude to run the website price update.")
else:
    notes.append(f"Prices copied from Airbnb on {start:%d %b %Y}; they stay right until you change prices on Airbnb.")

notes.append(f"Availability last updated {updated:%d %b %H:%M} UTC; {len(booked)} booked or blocked nights.")

report = ["## Website price check – " + today.strftime("%d %b %Y"), ""]
report += ["**Needs attention**", ""] + [f"- {p}" for p in problems] + [""] if problems else ["All fine.", ""]
report += [f"- {n}" for n in notes]
open("check_report.md", "w").write("\n".join(report) + "\n")
print("\n".join(report))
sys.exit(1 if problems else 0)
