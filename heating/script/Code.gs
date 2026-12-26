// Guest Heating. Runs in Google Apps Script and holds the only link to the Nest.
// Script Properties needed: CLIENT_ID, CLIENT_SECRET, NEST_PROJECT_ID, WEB_APP_URL (the "Only myself" address).
// Two deployments of this one script:
//   "Only myself" = host page. "Anyone" = guest door, used by the page at PAGE_URL.
// Every function a browser could call either checks isHost_() or is harmless (tick). Names ending in _ are private.

// ---------- settings ----------
var PAGE_URL = 'https://studio.atin.co.uk/heating/';
var BOOST_C = 20;
var BACKGROUND_C = 16;
var BOOST_MIN = 60;                         // one press; guests can press again when it ends, with no daily limit
var MORNING_FROM = '05:00', MORNING_TO = '09:00';
var MAX_WRONG_PINS = 20;                   // per hour, everyone together
var AIRBNB_FROM = '14:00', AIRBNB_TO = '10:00'; // heating hours for Airbnb stays: an hour before check-in, to checkout morning
var OFF_FROM_MONTH = 4, OFF_TO_MONTH = 10;  // arrivals April to October: link is made but not emailed; it waits on the host page
var WARM_UP_H = 3;                         // hours before check-in that Eco goes off
var SHORT_GAP_H = 6;                       // no Eco if the next warm-up is this soon after checkout
var KEEP_DAYS = 7;                         // booking details are deleted this long after checkout

var TZ = 'Europe/London';
var MIN = 60000, DAY = 86400000;
var API = 'https://smartdevicemanagement.googleapis.com/v1/';

// ---------- storage ----------
function props_() { return PropertiesService.getScriptProperties(); }
function need_(name) {
  var v = (props_().getProperty(name) || '').trim();
  if (!v) throw new Error('Script Property missing: ' + name);
  return v;
}
function load_(name, fallback) {
  var v = props_().getProperty(name);
  return v ? JSON.parse(v) : fallback;
}
function save_(name, value) {
  if (value === null) props_().deleteProperty(name);
  else props_().setProperty(name, JSON.stringify(value));
}
function locked_(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('Busy just now. Please try again in a minute.');
  try { return work(); } finally { lock.releaseLock(); }
}

// ---------- time ----------
function now_() { return Date.now(); }
function fmt_(ms, pattern) { return Utilities.formatDate(new Date(ms), TZ, pattern); }
function local_(text) { return Utilities.parseDate(text, TZ, 'yyyy-MM-dd HH:mm').getTime(); }
function nice_(ms) { return fmt_(ms, "EEE d MMM 'at' HH:mm"); }

// ---------- Nest ----------
function token_(fields) {
  fields.client_id = need_('CLIENT_ID');
  fields.client_secret = need_('CLIENT_SECRET');
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token',
    { method: 'post', payload: fields, muteHttpExceptions: true });
  var body = JSON.parse(r.getContentText());
  if (r.getResponseCode() !== 200) throw new Error('Nest sign-in failed: ' + (body.error_description || body.error));
  return body;
}
function connect_(code) {
  var t = token_({ grant_type: 'authorization_code', code: code, redirect_uri: need_('WEB_APP_URL') });
  if (!t.refresh_token) throw new Error('Google gave no lasting pass. Press Connect again.');
  props_().setProperty('REFRESH_TOKEN', t.refresh_token);
  CacheService.getScriptCache().remove('ACCESS');
  thermostat_(); // Google needs one device listing to finish the link
}
function nest_(path, body) {
  var cache = CacheService.getScriptCache(), access = cache.get('ACCESS');
  if (!access) {
    access = token_({ grant_type: 'refresh_token', refresh_token: need_('REFRESH_TOKEN') }).access_token;
    cache.put('ACCESS', access, 3000);
  }
  var opt = { headers: { Authorization: 'Bearer ' + access }, muteHttpExceptions: true };
  if (body) { opt.method = 'post'; opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(API + path, opt), out = {};
  try { out = JSON.parse(r.getContentText() || '{}'); } catch (e) { /* not JSON: the status below says enough */ }
  if (r.getResponseCode() === 401) cache.remove('ACCESS');
  if (r.getResponseCode() !== 200) throw new Error('Nest: ' + ((out.error && out.error.message) || r.getResponseCode()));
  return out;
}
function thermostat_() {
  var all = (nest_('enterprises/' + need_('NEST_PROJECT_ID') + '/devices').devices || [])
    .filter(function (d) { return d.type === 'sdm.devices.types.THERMOSTAT'; });
  if (all.length !== 1) throw new Error('Expected one thermostat but found ' + all.length + '.');
  var t = all[0].traits;
  function get(trait, field) { var x = t['sdm.devices.traits.' + trait]; return x && x[field]; }
  var s = {
    name: all[0].name,
    online: get('Connectivity', 'status') !== 'OFFLINE',
    mode: get('ThermostatMode', 'mode'),
    eco: get('ThermostatEco', 'mode') === 'MANUAL_ECO',
    target: get('ThermostatTemperatureSetpoint', 'heatCelsius'),
    room: get('Temperature', 'ambientTemperatureCelsius')
  };
  if (typeof s.room === 'number') CacheService.getScriptCache().put('ROOM', String(s.room), 180);
  return s;
}
function command_(s, command, params) {
  nest_(s.name + ':executeCommand', { command: 'sdm.devices.commands.' + command, params: params });
}
function setTarget_(s, celsius) {
  if (s.eco) { // the Nest refuses a new target while Eco is on
    command_(s, 'ThermostatEco.SetMode', { mode: 'OFF' });
    Utilities.sleep(3000);
  }
  command_(s, 'ThermostatTemperatureSetpoint.SetHeat', { heatCelsius: celsius });
}
function eco_(s) { command_(s, 'ThermostatEco.SetMode', { mode: 'MANUAL_ECO' }); }
function room_() {
  var c = CacheService.getScriptCache().get('ROOM');
  if (c) return Number(c);
  try { return thermostat_().room; } catch (e) { return null; }
}

// ---------- boosts ----------
// BOOST = {id, name, until, eco, checked, failing, told}. eco: Eco was on beforehand. It stays saved until the heating is confirmed back down.
function running_() { var b = load_('BOOST', null); return b && b.until > now_() ? b : null; }

function startBoost_(id, name, until, force) {
  var s = thermostat_();
  if (!s.online) throw new Error('The thermostat is offline just now.');
  if (s.mode !== 'HEAT') throw new Error('The heating is switched off at the thermostat.');
  if (!force && !load_('BOOST', null) && !s.eco && s.target >= BOOST_C - 0.3) {
    throw new Error('The heating is already set to ' + BOOST_C + '°C.');
  }
  var b = { id: id, name: name, until: until, eco: s.eco, checked: now_() };
  save_('BOOST', b); // saved first, so tick() tidies up whatever happens next
  try { setTarget_(s, BOOST_C); } catch (e) {
    b.until = now_();
    save_('BOOST', b);
    throw e;
  }
}
function minder_() {
  var b = load_('BOOST', null);
  if (!b) return;
  try {
    if (now_() >= b.until) {
      var s = thermostat_();
      if (!s.online) throw new Error('The thermostat is offline.');
      if (s.mode === 'HEAT') {
        setTarget_(s, BACKGROUND_C);
        if (b.eco && props_().getProperty('STAGE') === 'empty') eco_(s); // a host test between guests
      }
      save_('BOOST', null);
      if (b.told) notify_('Heating is back to normal', 'The heating has now been put back to ' + BACKGROUND_C + '°C.');
      return;
    }
    if (now_() - b.checked >= 5 * MIN) { // a schedule change or Eco may have cut in
      var c = thermostat_();
      if (c.mode === 'HEAT' && (c.eco || c.target < BOOST_C - 0.3)) setTarget_(c, BOOST_C);
      b.checked = now_();
      delete b.failing;
      save_('BOOST', b);
    }
  } catch (e) {
    b.failing = b.failing || now_();
    if (!b.told && now_() - b.failing >= 10 * MIN) {
      b.told = true;
      notify_('Heating needs a look', 'The app has been unable to control the thermostat for 10 minutes and is still trying.\n\n' +
        e.message + '\n\nPlease check the temperature in the Google Home app.');
    }
    save_('BOOST', b);
  }
}
function mornings_(list) {
  var changed = false;
  list.forEach(function (b) {
    if (!b.morning || b.morning > now_()) return;
    var problem = '';
    try {
      if (now_() - b.morning < 30 * MIN) {
        startBoost_(b.id, b.name, Math.min(b.to, now_() + BOOST_MIN * MIN), true);
      } else problem = b.why || 'it could not be started within 30 minutes';
    } catch (e) { b.why = e.message; changed = true; return; } // tried again next minute
    notify_(problem ? 'Morning heating did not come on' : 'Morning heating is on',
      b.name + ', ' + nice_(b.morning) + (problem ? '\n\n' + problem : ''));
    delete b.morning; delete b.why;
    changed = true;
  });
  if (changed) save_('BOOKINGS', list);
}
// ---------- between guests ----------
// Eco goes on at checkout and off before the next check-in. It acts only at those moments,
// so anything the host changes by hand in between is left alone.
function stage_(list) {
  if (load_('BOOST', null)) return; // let a boost finish first
  var was = props_().getProperty('STAGE'), hours = WARM_UP_H + (was === 'guest' ? SHORT_GAP_H : 0);
  var due = list.filter(function (b) { return b.from - hours * 60 * MIN <= now_() && now_() < b.to; })
    .sort(function (a, b) { return a.from - b.from; })[0];
  var stage = due ? 'guest' : 'empty';
  if (stage === was) return;
  if (!was && !due) { props_().setProperty('STAGE', stage); return; } // first run: someone may be staying who is not listed
  var quiet = offSeason_({ from: now_() }), off = false; // no Eco emails in the warm months
  try {
    var s = thermostat_();
    if (!s.online) throw new Error('The thermostat is offline.');
    off = s.mode !== 'HEAT'; // the host has switched the heating off, so leave it off
    if (off) { /* nothing to change */ }
    else if (due) setTarget_(s, BACKGROUND_C);
    else if (!s.eco) eco_(s);
  } catch (e) {
    var f = load_('STAGEFAIL', { since: now_() });
    if (!quiet && !f.told && now_() - f.since >= 10 * MIN) {
      f.told = true;
      notify_(due ? 'Heating is not ready for ' + due.name : 'Heating could not go onto Eco',
        e.message + '\n\nThe app is still trying. You may want to do it yourself in the Google Home app.');
    }
    save_('STAGEFAIL', f);
    return;
  }
  save_('STAGEFAIL', null);
  props_().setProperty('STAGE', stage);
  if (quiet) return;
  if (off) {
    if (due) notify_('Heating is switched off for ' + due.name, 'The thermostat is not set to Heat, so boosts will not work. Please set it to Heat in the Google Home app.');
  } else if (due) notify_('Heating is ready for ' + due.name, 'Eco is off and the studio is set to ' + BACKGROUND_C + '°C.');
  else {
    var next = list.filter(function (b) { return b.from > now_(); }).sort(function (a, b) { return a.from - b.from; })[0];
    notify_('Heating is now on Eco', (next ? 'It will warm up for ' + next.name + ', who arrives ' + nice_(next.from) + '.'
      : 'No later booking has been entered, so it will STAY on Eco. Add the next guest on your host page:\n' + need_('WEB_APP_URL')));
  }
}
function daily_(list) {
  var today = fmt_(now_(), 'yyyy-MM-dd');
  if (props_().getProperty('DAILY') === today || Number(fmt_(now_(), 'H')) < 10) return;
  props_().setProperty('DAILY', today);
  var keep = list.filter(function (b) { return b.to > now_() - KEEP_DAYS * DAY; });
  if (keep.length !== list.length) save_('BOOKINGS', keep);
  try { thermostat_(); } catch (e) {
    notify_('Heating app cannot reach the Nest', e.message + '\n\nOpen your host page and press Connect to Nest:\n' + need_('WEB_APP_URL'));
  }
}
// Runs every minute. Safe for anyone to trigger: it only does what is already due.
function tick() {
  locked_(function () {
    var list = load_('BOOKINGS', []);
    mornings_(list);
    minder_();
    stage_(list);
    daily_(list);
  });
}
function ensureTimer_() {
  var all = ScriptApp.getProjectTriggers();
  all.forEach(function (t) { if (t.getHandlerFunction() !== 'tick') ScriptApp.deleteTrigger(t); });
  if (!all.some(function (t) { return t.getHandlerFunction() === 'tick'; })) {
    ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  }
}
function notify_(subject, text, html) { // an email problem must never stop the heating
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, text, html ? { htmlBody: html } : {}); } catch (e) { console.error(e.message); }
}

// ---------- guest door ----------
function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents);
    out = q.action === 'login' ? login_(String(q.pin || '')) : guest_(q);
    out.ok = true;
  } catch (err) {
    out = { ok: false, error: err.message, signedOut: !!err.signedOut };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function out_(message) { var e = new Error(message); e.signedOut = true; return e; }
function current_(b) {
  if (!b || now_() >= b.to) throw out_('Your heating control has now finished. Thank you for staying.');
  if (now_() < b.from) throw new Error('Your heating control starts on ' + nice_(b.from) + '.');
  return b;
}
function login_(pin) {
  return locked_(function () {
    var w = load_('WRONG', { n: 0, since: 0 });
    if (now_() - w.since > 60 * MIN) w = { n: 0, since: now_() };
    if (w.n >= MAX_WRONG_PINS) throw new Error('Too many wrong PINs. Please use the link in your message, or try again in an hour.');
    var b = load_('BOOKINGS', []).filter(function (x) { return x.pin === pin.replace(/\D/g, '') && now_() < x.to; })[0];
    if (!b) {
      w.n++;
      save_('WRONG', w);
      if (w.n === MAX_WRONG_PINS) notify_('Heating: too many wrong PINs', 'New PIN sign-ins are paused for up to an hour. Guests already signed in are not affected.');
      throw new Error('That PIN is not right. Please check your message.');
    }
    current_(b);
    var s = state_(b);
    s.key = b.key;
    return s;
  });
}
function guest_(q) {
  function find(list) { return list.filter(function (x) { return x.key === q.key; })[0]; }
  if (q.action === 'status') return state_(current_(find(load_('BOOKINGS', []))));
  return locked_(function () {
    var list = load_('BOOKINGS', []), b = current_(find(list));
    if (q.action === 'boost') {
      if (running_()) throw new Error('The heating is already on.');
      var until = Math.min(b.to, now_() + BOOST_MIN * MIN);
      startBoost_(b.id, b.name, until);
      notify_('Heating boost', b.name + ' turned the heating on until ' + fmt_(until, 'HH:mm') + '.');
    } else if (q.action === 'stop') {
      var on = running_();
      if (on && on.id === 'host') throw new Error('Your host has the heating on just now.');
      if (on) {
        stop_(on);
        if (load_('BOOST', null)) throw new Error('The heating could not be turned off just now. It will keep trying every minute.');
      }
    } else if (q.action === 'morning') {
      var time = String(q.time);
      if (!/^\d\d:(00|15|30|45)$/.test(time) || time < MORNING_FROM || time > MORNING_TO) throw new Error('Please choose a time from the list.');
      var at = local_(fmt_(now_(), 'yyyy-MM-dd') + ' ' + time);
      if (at <= now_()) at = local_(fmt_(now_() + DAY, 'yyyy-MM-dd') + ' ' + time);
      if (at >= b.to) throw new Error('That is after your heating control finishes.');
      b.morning = at; delete b.why;
      save_('BOOKINGS', list);
    } else if (q.action === 'cancelMorning') {
      delete b.morning; delete b.why;
      save_('BOOKINGS', list);
    } else throw new Error('Unknown request.');
    return state_(b);
  });
}
function state_(b) {
  var r = running_();
  return {
    name: b.name, checkout: nice_(b.to), room: room_(), boostC: BOOST_C, backgroundC: BACKGROUND_C,
    canMorning: local_(fmt_(now_() + DAY, 'yyyy-MM-dd') + ' ' + MORNING_FROM) < b.to || now_() < local_(fmt_(now_(), 'yyyy-MM-dd') + ' ' + MORNING_TO),
    on: r ? { until: fmt_(r.until, 'HH:mm'), ms: r.until - now_() } : null,
    morning: b.morning ? { time: fmt_(b.morning, 'HH:mm'), text: nice_(b.morning) } : null
  };
}

// ---------- host ----------
function isHost_() {
  var me = Session.getEffectiveUser().getEmail();
  return !!me && Session.getActiveUser().getEmail() === me;
}
function hostOnly_() { if (!isHost_()) throw new Error('Host only.'); }

function hostState() {
  hostOnly_();
  ensureTimer_();
  var s = { bookings: [], nest: '', on: '', staying: '' }, r = load_('BOOST', null);
  if (r) s.on = r.until > now_() ? r.name + ' until ' + fmt_(r.until, 'HH:mm') : 'Finishing: going back to ' + BACKGROUND_C + '°C';
  try {
    var t = thermostat_();
    s.nest = (t.online ? '' : 'OFFLINE. ') + 'Room ' + (typeof t.room === 'number' ? t.room.toFixed(1) + '°C' : '?') +
      (t.mode !== 'HEAT' ? ', mode ' + t.mode : t.eco ? ', Eco on' : ', set to ' + Number(t.target).toFixed(1) + '°C');
  } catch (e) { s.nest = 'PROBLEM: ' + e.message; }
  s.staying = load_('BOOKINGS', []).filter(function (b) { return b.from <= now_() && now_() < b.to; }).map(function (b) { return b.name; }).join(' and ');
  s.bookings = load_('BOOKINGS', []).sort(function (a, b) { return a.from - b.from; }).map(function (b) {
    return {
      id: b.id, name: b.name, when: nice_(b.from) + ' to ' + nice_(b.to) +
        (b.code && offSeason_(b) ? '. Warm season: only send this if the weather turns cold.' : ''), over: b.to <= now_(),
      message: message_(b), pin: b.pin
    };
  });
  return s;
}
function message_(b) {
  return 'Hi ' + (b.name === 'Guest' ? 'there' : b.name) + ', the studio heating keeps to about ' + BACKGROUND_C + '°C. To warm it to ' + BOOST_C +
    '°C for an hour, even on your way back, open this link:\n' + PAGE_URL + '#k=' + b.key +
    '\n\nYou can also set it the night before to come on in the morning.\n\nIf a page asks for a PIN, yours is:\n\n' + b.pin +
    '\n\nIt all works from ' + nice_(b.from) + ' until ' + nice_(b.to) + '.';
}
// The same message laid out for email, with the PIN large and alone so it is easy to select. Emails cannot run a copy button.
function mailHtml_(intro, b) {
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var parts = message_(b).split('\n\n' + b.pin + '\n\n');
  function para(t) { return '<p style="margin:0 0 16px;white-space:pre-line">' + esc(t) + '</p>'; }
  return '<div style="font:17px/1.5 Arial,sans-serif;color:#1d1a17;max-width:560px">' + para(intro) +
    '<p style="margin:0 0 20px"><a href="' + esc(need_('WEB_APP_URL')) + '" style="display:inline-block;background:#1f3d33;color:#fff;' +
    'padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold">Open host page to copy it in one tap</a></p>' +
    '<div style="border:1px solid #e6ddd2;border-radius:12px;padding:16px">' + para(parts[0]) +
    '<p style="margin:0 0 16px;font-size:36px;font-weight:bold;letter-spacing:2px">' + esc(b.pin) + '</p>' + para(parts[1]) + '</div></div>';
}
function add_(list, name, from, to) {
  var pin;
  do { pin = String(parseInt(Utilities.getUuid().slice(0, 8), 16) % 1000000).padStart(6, '0'); }
  while (list.some(function (b) { return b.pin === pin; }));
  var b = { id: Utilities.getUuid().slice(0, 8), name: name, from: from, to: to, pin: pin,
    key: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '') };
  list.push(b);
  return b;
}
function hostAdd(name, from, to) { // stays may overlap: several guests can have access at once
  hostOnly_();
  locked_(function () {
    var shape = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
    name = String(name || '').trim().slice(0, 40);
    if (!name || !shape.test(from) || !shape.test(to)) throw new Error('Please fill in the name and both times.');
    var a = local_(from.replace('T', ' ')), z = local_(to.replace('T', ' '));
    if (z <= a || z <= now_()) throw new Error('Checkout must be after check-in and in the future.');
    var list = load_('BOOKINGS', []);
    add_(list, name, a, z);
    save_('BOOKINGS', list);
  });
  return hostState();
}
function hostCancel(id) {
  hostOnly_();
  locked_(function () {
    save_('BOOKINGS', load_('BOOKINGS', []).filter(function (b) { return b.id !== id; }));
    var b = load_('BOOST', null);
    if (b && b.id === id) stop_(b);
  });
  return hostState();
}
function hostStop() {
  hostOnly_();
  locked_(function () { var b = load_('BOOST', null); if (b) stop_(b); });
  return hostState();
}
function hostBoost() {
  hostOnly_();
  locked_(function () {
    if (running_()) throw new Error('The heating is already on.');
    startBoost_('host', 'You', now_() + BOOST_MIN * MIN, true);
  });
  return hostState();
}
function hostNormal() { hostOnly_(); locked_(function () { setTarget_(quiet_(), BACKGROUND_C); }); return hostState(); }
function hostEco() { hostOnly_(); locked_(function () { var s = quiet_(); if (!s.eco) eco_(s); }); return hostState(); }
function quiet_() { // ends any boost, then gives the thermostat ready for a change by hand
  var b = load_('BOOST', null);
  if (b) stop_(b);
  if (load_('BOOST', null)) throw new Error('The heating could not be changed just now. It will keep trying to go back to ' + BACKGROUND_C + '°C.');
  var s = thermostat_();
  if (!s.online) throw new Error('The thermostat is offline just now.');
  if (s.mode !== 'HEAT') throw new Error('The thermostat is not set to Heat. Please change that in the Google Home app.');
  return s;
}
function stop_(b) { b.until = now_(); save_('BOOST', b); minder_(); }
function hostTest() {
  hostOnly_();
  locked_(function () {
    if (running_()) throw new Error('A boost is already running.');
    startBoost_('host', 'Test', now_() + 10 * MIN, true);
  });
  return hostState();
}

// ---------- Airbnb ----------
// Called every hour by the private "Guest Heating Airbnb" script, which uses this one as a library.
// stays = every Airbnb booking now in the calendar feed: [{code, name, from: 'yyyy-MM-dd', to: 'yyyy-MM-dd'}]
function offSeason_(b) { var m = Number(fmt_(b.from, 'M')); return m >= OFF_FROM_MONTH && m <= OFF_TO_MONTH; }
function airbnbSync(stays) {
  hostOnly_();
  var mail = [];
  locked_(function () {
    var list = load_('BOOKINGS', []), seen = {};
    stays.forEach(function (s) {
      if (!/^[A-Z0-9]{8,12}$/.test(s.code) || !/^\d{4}-\d\d-\d\d$/.test(s.from) || !/^\d{4}-\d\d-\d\d$/.test(s.to)) return;
      seen[s.code] = true;
      var from = local_(s.from + ' ' + AIRBNB_FROM), to = local_(s.to + ' ' + AIRBNB_TO);
      var name = String(s.name || '').trim().slice(0, 40);
      if (to <= now_() || to <= from) return;
      var b = list.filter(function (x) { return x.code === s.code; })[0];
      if (!b) {
        b = add_(list, name || 'Guest', from, to);
        b.code = s.code;
        if (!offSeason_(b)) mail.push(['Heating link for ' + b.name + ', arriving ' + nice_(from), 'New Airbnb booking. Paste this into the Airbnb chat:', b]);
        return;
      }
      delete b.gone;
      var named = name && b.name === 'Guest', moved = b.from !== from || b.to !== to;
      if (named) b.name = name;
      if (moved) { b.from = from; b.to = to; if (b.morning && b.morning >= to) delete b.morning; }
      if ((moved || named) && !offSeason_(b)) mail.push([(moved ? 'New dates for ' : 'Name added for ') + b.name + '\'s heating link',
        'The link and PIN are the same. Updated message for the Airbnb chat:', b]);
    });
    // Cancelled: missing from the feed for 3 hours. Stays already under way are left alone, as the feed may drop them.
    list = list.filter(function (b) {
      if (!b.code || seen[b.code] || b.from <= now_()) return true;
      b.gone = b.gone || now_();
      if (now_() - b.gone < 180 * MIN) return true;
      if (!offSeason_(b)) mail.push(['Heating link switched off for ' + b.name, 'The Airbnb booking for ' + nice_(b.from) + ' is no longer in your calendar.']);
      return false;
    });
    save_('BOOKINGS', list);
  });
  mail.forEach(function (m) { if (m[2]) notify_(m[0], m[1] + '\n\n' + message_(m[2]), mailHtml_(m[1], m[2])); else notify_(m[0], m[1]); });
  return mail.length;
}

// ---------- pages ----------
function doGet(e) {
  if (!isHost_()) {
    return HtmlService.createHtmlOutput('<p style="font:18px Arial"><a target="_top" href="' + PAGE_URL + '">Open the heating page</a></p>');
  }
  var note = '';
  try {
    var p = (e && e.parameter) || {};
    if (p.code) { connect_(p.code); note = 'Connected to the Nest.'; }
    else if (p.error) note = 'Google refused the connection: ' + p.error;
  } catch (err) { note = 'PROBLEM: ' + err.message; }
  var link = 'https://nestservices.google.com/partnerconnections/' + encodeURIComponent(need_('NEST_PROJECT_ID')) + '/auth' +
    '?redirect_uri=' + encodeURIComponent(need_('WEB_APP_URL')) + '&access_type=offline&prompt=consent&response_type=code' +
    '&client_id=' + encodeURIComponent(need_('CLIENT_ID')) + '&scope=' + encodeURIComponent('https://www.googleapis.com/auth/sdm.service');
  var t = HtmlService.createTemplateFromFile('Host');
  t.note = note;
  t.link = link;
  return t.evaluate().setTitle('Heating').setFaviconUrl(PAGE_URL + 'icon.png').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
