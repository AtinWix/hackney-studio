# Guest Heating

Lets a guest warm the studio for one hour at a time, as often as they like, or book a morning hour, during their stay only.

- `index.html`: guest page, at https://studio.atin.co.uk/heating/
- `privacy.html`: privacy page, also given to Google
- `script/Code.gs` and `script/Host.html`: the Google Apps Script that controls the Nest. These are copies: changes here do nothing until they are pasted into the script and both deployments are updated. Temperatures and limits are at the top of `Code.gs`.
- `script/airbnb/`: a separate private script. Every hour it reads the Airbnb calendar feed and the subject lines of Airbnb's confirmation emails, then makes, updates or removes guests' heating links. It uses the main script as a library, so its library version must be raised when `airbnbSync` changes. It is the only part with access to Gmail.

For arrivals from April to October no email is sent. The link is still made and waits on the host page in case of cold weather (`OFF_FROM_MONTH`, `OFF_TO_MONTH`).

No passwords or keys belong in this folder. They are kept in the script's Script Properties.

Stays may overlap, so several guests can have access at once. They share one heating: any of them can turn a boost off.

Between guests the script puts the Nest on Eco. It takes it off 3 hours before the next stay starts (`WARM_UP_H`), and skips Eco when the gap is short (`SHORT_GAP_H`). It acts only at those moments, so changes made by hand are left alone. The Eco temperature itself is set on the Nest.
