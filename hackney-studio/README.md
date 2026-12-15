# Atin's Place – direct booking site

Static site for GitHub Pages. Guests pick dates, see the full price, and send a booking request by email. You confirm and send a Stripe payment link.

## Setup (once)
1. Put these files in the repo `AtinWix/hackney-studio`.
2. Settings → Secrets and variables → Actions → New repository secret
   - Name: `AIRBNB_ICAL_URL`
   - Value: your Airbnb calendar export link (the .ics link)
3. Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.
4. Actions → "Update availability from Airbnb" → Run workflow (it then runs every 3 hours).
5. In `index.html`, change `CONTACT_EMAIL` near the bottom.

## Prices
These are set in the SETTINGS block at the bottom of `index.html`: weeknight £125, weekend £160, winter weeknight £100, Jul–Aug £138/£176, NYE +50% with a 3-night minimum, cleaning £50, £20 per extra guest per night, 2-night minimum, 10% off within 3 days of arrival or for 7+ nights. Direct rates are 5% below Airbnb.

Nightly prices come from `prices.txt`, a copy of the Airbnb calendar prices. It stays right until you change prices on Airbnb, so it only needs updating then (ask Claude to run the website price update from Airbnb). Availability (`busy.json`) updates on its own every 3 hours.

## Weekly check (online, no computer needed)
Every Monday morning, Actions → "Weekly website price check" checks that availability is still updating, that every bookable night in the next 12 months has an Airbnb price, and that the prices were copied from Airbnb in the last 90 days. If something needs attention it opens a GitHub issue, which GitHub emails to you, and it closes the issue once all is fine again. You can also run it any time from the Actions tab.

## Taking payment
Stripe Dashboard → Payment Links → create a link for the quoted amount in GBP → email it to the guest, or send bank details if they chose bank transfer. Block the dates in Airbnb straight away so the calendars stay in step.
