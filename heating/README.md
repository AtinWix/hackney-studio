# Guest Heating

Lets a guest warm the studio for one hour, or book a morning hour, during their stay only.

- `index.html`: guest page, at https://studio.atin.co.uk/heating/
- `privacy.html`: privacy page, also given to Google
- `script/Code.gs` and `script/Host.html`: the Google Apps Script that controls the Nest. These are copies: changes here do nothing until they are pasted into the script and both deployments are updated. Temperatures and limits are at the top of `Code.gs`.

No passwords or keys belong in this folder. They are kept in the script's Script Properties.
