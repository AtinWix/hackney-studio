// Guest Heating Airbnb. A private helper with no web page: it is the only part that can see Gmail.
// Every hour it reads the Airbnb calendar feed, looks up each guest's first name, and passes both to the heating script.
// It looks in the bin too, as the host clears these emails out.
// It reads only the sender and subject line of Airbnb's "Reservation confirmed" emails, never the message itself.
// Script Property needed: AIRBNB_ICAL_URL (Airbnb's calendar export link; treat it as private).
// Library needed: the "Guest Heating Test" script, named Heating.

function setup() { // run once by hand
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyHours(1).create();
  sync();
}
function sync() {
  var stays = stays_();
  stays.forEach(function (s) { s.name = firstName_(s.code); });
  console.log(stays.length + ' Airbnb bookings found, ' + Heating.airbnbSync(stays) + ' emails sent');
}
function stays_() {
  var url = (PropertiesService.getScriptProperties().getProperty('AIRBNB_ICAL_URL') || '').trim();
  if (!url) throw new Error('Script Property missing: AIRBNB_ICAL_URL');
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }), text = r.getContentText();
  if (r.getResponseCode() !== 200 || text.trim().indexOf('BEGIN:VCALENDAR') !== 0 || text.indexOf('END:VCALENDAR') < 0) {
    throw new Error('Airbnb did not send a calendar (' + r.getResponseCode() + '). Nothing was changed.');
  }
  return parse_(text);
}
function parse_(text) {
  return text.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1).map(function (ev) {
    function day(name) { var m = ev.match(new RegExp('^' + name + '[^:\\r\\n]*:(\\d{4})(\\d\\d)(\\d\\d)', 'm')); return m && m.slice(1).join('-'); }
    var code = ev.match(/reservations\/details\/([A-Z0-9]{8,12})/); // blocked nights have no booking code
    return code && day('DTSTART') && day('DTEND') ? { code: code[1], from: day('DTSTART'), to: day('DTEND') } : null;
  }).filter(Boolean);
}
function firstName_(code) {
  var store = PropertiesService.getScriptProperties(), known = store.getProperty('NAME_' + code);
  if (known) return known;
  var found = Gmail.Users.Messages.list('me', { q: 'from:automated@airbnb.com subject:"Reservation confirmed" "' + code + '"', maxResults: 5, includeSpamTrash: true }).messages || [];
  for (var i = 0; i < found.length; i++) {
    var headers = Gmail.Users.Messages.get('me', found[i].id, { format: 'metadata', metadataHeaders: ['Subject'] }).payload.headers || [];
    var m = headers.length && headers[0].value.match(/Reservation confirmed - (\S+).* arrives /);
    if (m) { store.setProperty('NAME_' + code, m[1]); return m[1]; }
  }
  return '';
}
