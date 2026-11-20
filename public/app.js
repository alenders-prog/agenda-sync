// Afsprakenpagina: inloggen (Supabase), afspraken tonen/wijzigen/annuleren,
// nieuwe afspraak via de ingesloten Google-boekingspagina.
// Alle tekst wordt via textContent geplaatst (geen HTML-injectie).

const $ = (id) => document.getElementById(id);
const TZ = 'Europe/Amsterdam';
const dayFmt = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const timeFmt = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

const GOOGLE_MESSAGES = {
  gekoppeld: 'Google Agenda is gekoppeld.',
  geweigerd: 'Koppelen afgebroken: geen toestemming gegeven.',
  'geen-toestemming': 'Koppelen mislukt: vink de toestemming voor de agenda aan.',
  'verkeerd-account': 'Koppelen mislukt: er is met een ander Google-account ingelogd.',
  ongeldig: 'Koppelen mislukt: verlopen of ongeldige aanvraag. Probeer opnieuw.',
  fout: 'Koppelen mislukt. Probeer het opnieuw.',
};

let sb = null;
let me = null;
let editing = null;

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function notice(text) {
  $('notice').textContent = text || '';
  $('notice').hidden = !text;
}

function show(section) {
  $('login-section').hidden = section !== 'login';
  $('app-section').hidden = section !== 'app';
  $('who').hidden = section !== 'app';
}

async function api(path, options = {}) {
  const { data } = await sb.auth.getSession();
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${data.session ? data.session.access_token : ''}`,
    },
  });
  if (res.status === 401) {
    await sb.auth.signOut();
    show('login');
    throw new Error('Log opnieuw in.');
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error((body && body.error) || 'Er ging iets mis.'), { status: res.status, body });
  return body;
}

function whenLabel(a) {
  const start = new Date(a.start);
  return `${dayFmt.format(start)}, ${timeFmt.format(start)} – ${timeFmt.format(new Date(a.end))}`;
}

// ── Kalenderweergave (zoals de Google-boekingspagina) ─────────────────────
// Datums werken met sleutels "JJJJ-MM-DD" in Nederlandse tijd; rekenen
// gebeurt in UTC zodat zomer-/wintertijd geen dagen laat verspringen.

const DOW_SHORT = ['ZO', 'MA', 'DI', 'WO', 'DO', 'VR', 'ZA'];
const DOW_MINI = ['M', 'D', 'W', 'D', 'V', 'Z', 'Z'];
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const monthFmt = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const cal = { appointments: [], byDay: new Map(), start: null, month: null };

const keyOf = (date) => keyFmt.format(date);
const parseKey = (k) => k.split('-').map(Number);
const utcOf = (k) => { const [y, m, d] = parseKey(k); return new Date(Date.UTC(y, m - 1, d)); };
const keyFromUtc = (dt) => dt.toISOString().slice(0, 10);
const addDays = (k, n) => { const dt = utcOf(k); dt.setUTCDate(dt.getUTCDate() + n); return keyFromUtc(dt); };
// Net als Google: zoveel dagkolommen als er passen (±120px per kolom), maximaal een week.
const visibleCols = () => {
  const width = $('day-cols').clientWidth || window.innerWidth;
  return Math.max(1, Math.min(7, Math.floor(width / 120)));
};

function tzLabel() {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName').value;
  return `(${offset}) Midden-Europese tijd - Amsterdam`;
}

async function loadAppointments() {
  $('list-status').textContent = cal.appointments.length ? '' : 'Afspraken laden…';
  try {
    const { appointments } = await api('/api/afspraken');
    cal.appointments = appointments;
    cal.byDay = new Map();
    for (const a of appointments) {
      const k = keyOf(new Date(a.start));
      if (!cal.byDay.has(k)) cal.byDay.set(k, []);
      cal.byDay.get(k).push(a);
    }
    const today = keyOf(new Date());
    if (!cal.start) {
      // Begin bij de eerstvolgende dag met een afspraak, anders vandaag.
      cal.start = [...cal.byDay.keys()].sort().find((k) => k >= today) || today;
    }
    cal.month = cal.month || cal.start.slice(0, 7);
    $('list-status').textContent = appointments.length ? '' : 'Er zijn geen geplande afspraken.';
    renderCalendar();
    runSearch();
  } catch (err) {
    $('list-status').textContent = err.message;
  }
}

function selectDay(k) {
  cal.start = k;
  cal.month = k.slice(0, 7);
  renderCalendar();
}

function renderCalendar() {
  $('tz-label').textContent = tzLabel();
  renderMini();
  renderDays();
}

function renderMini() {
  const [y, m] = parseKey(`${cal.month}-01`);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const label = monthFmt.format(first);
  $('mini-month').textContent = label.charAt(0).toUpperCase() + label.slice(1);

  const today = keyOf(new Date());
  const lead = (first.getUTCDay() + 6) % 7; // maandag = eerste kolom
  const gridStart = addDays(keyFromUtc(first), -lead);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;

  const nodes = DOW_MINI.map((d) => el('span', { className: 'mini-dow', textContent: d }));
  for (let i = 0; i < cells; i++) {
    const k = addDays(gridStart, i);
    const classes = ['mini-day'];
    if (k.slice(0, 7) !== cal.month) classes.push('other');
    if (k < today) classes.push('past');
    if (cal.byDay.has(k)) classes.push('has');
    if (k === cal.start) classes.push('sel');
    const count = (cal.byDay.get(k) || []).length;
    const btn = el('button', { type: 'button', className: classes.join(' '), textContent: String(Number(k.slice(8))) });
    btn.setAttribute('aria-label', `${dayFmt.format(utcOf(k))}${count ? `, ${count} afspraak${count > 1 ? 'en' : ''}` : ''}`);
    btn.addEventListener('click', () => selectDay(k));
    nodes.push(btn);
  }
  $('mini-grid').replaceChildren(...nodes);
}

function renderDays() {
  const cols = visibleCols();
  $('day-cols').style.setProperty('--cols', cols);
  const nodes = [];
  for (let i = 0; i < cols; i++) {
    const k = addDays(cal.start, i);
    const head = el('div', { className: `day-label${i === 0 ? ' sel' : ''}` }, [
      el('span', { className: 'dow', textContent: DOW_SHORT[utcOf(k).getUTCDay()] }),
      el('span', { className: 'num', textContent: String(Number(k.slice(8))) }),
    ]);
    const items = (cal.byDay.get(k) || []).map((a) => {
      const pill = el('button', { type: 'button', className: 'pill' }, [
        el('span', { textContent: timeFmt.format(new Date(a.start)) }),
        el('span', { className: 'pill-name', textContent: a.clientName || a.title || '(geen naam)' }),
      ]);
      pill.setAttribute('aria-label', `${whenLabel(a)}, ${a.clientName || 'geen naam'}`);
      pill.addEventListener('click', () => openDetail(a));
      return pill;
    });
    if (!items.length) items.push(el('span', { className: 'dash', textContent: '—', ariaHidden: 'true' }));
    nodes.push(el('div', { className: 'day-col' }, [head, ...items]));
  }
  $('day-cols').replaceChildren(...nodes);
}

// ── Zoeken ────────────────────────────────────────────────────────────────
// Zoekt in cliëntnaam, notitie, titel en datum/tijd; hoofdletters en accenten
// maken niet uit (janssens = Janssens, cliënt = client).

const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MAX_RESULTS = 20;

function searchText(a) {
  const start = new Date(a.start);
  return normalize([a.clientName, a.notes, a.title, dayFmt.format(start), timeFmt.format(start)].join(' '));
}

/** Tekst met de gevonden woorden gemarkeerd (veilig: alleen tekstnodes). */
function highlighted(text, terms) {
  const out = [];
  const norm = normalize(text);
  let i = 0;
  while (i < text.length) {
    let hit = null;
    for (const t of terms) if (t && norm.startsWith(t, i) && (!hit || t.length > hit.length)) hit = t;
    if (hit) {
      out.push(el('mark', { textContent: text.slice(i, i + hit.length) }));
      i += hit.length;
    } else {
      out.push(document.createTextNode(text[i]));
      i++;
    }
  }
  return out;
}

function runSearch() {
  const query = $('search').value.trim();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) {
    $('search-results').hidden = true;
    $('search-status').textContent = '';
    return;
  }
  const hits = cal.appointments.filter((a) => terms.every((t) => searchText(a).includes(t)));
  $('search-status').textContent = hits.length
    ? `${hits.length} afspra${hits.length === 1 ? 'ak' : 'ken'} gevonden${hits.length > MAX_RESULTS ? ` (eerste ${MAX_RESULTS} getoond)` : ''}.`
    : 'Geen afspraken gevonden.';
  $('search-results').replaceChildren(
    ...hits.slice(0, MAX_RESULTS).map((a) => {
      const btn = el('button', { type: 'button' }, [
        el('span', {}, highlighted(a.clientName || a.title || '(geen naam)', terms)),
        el('span', { className: 'r-when' }, highlighted(whenLabel(a), terms)),
      ]);
      btn.addEventListener('click', () => {
        selectDay(keyOf(new Date(a.start)));
        openDetail(a);
      });
      return el('li', {}, [btn]);
    })
  );
  $('search-results').hidden = !hits.length;
}

let detail = null;

function openDetail(a) {
  detail = a;
  $('detail-when').textContent = whenLabel(a);
  $('detail-client').textContent = a.clientName || '(geen naam)';
  $('detail-notes').textContent = a.notes || '';
  $('detail-notes').hidden = !a.notes;
  $('detail-delete').disabled = false;
  $('detail-dialog').showModal();
}

async function deleteAppointment(a, button) {
  const who = a.clientName ? ` met ${a.clientName}` : '';
  if (!confirm(`Afspraak${who} op ${whenLabel(a)} verwijderen?\n\nDe gasten krijgen een annuleringsmail van Google.`)) return;
  button.disabled = true;
  try {
    await api(`/api/afspraken/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
    $('detail-dialog').close();
    notice('Afspraak verwijderd. Het tijdstip is weer vrij.');
    await loadAppointments();
    $('booking-frame').src = me.bookingPageUrl; // vrijgekomen tijdstip direct tonen
  } catch (err) {
    notice(err.message);
    button.disabled = false;
  }
}

function openEdit(a) {
  editing = a;
  $('edit-when').textContent = whenLabel(a);
  $('edit-name').value = a.clientName || '';
  $('edit-notes').value = a.notes || '';
  $('edit-error').textContent = '';
  $('edit-dialog').showModal();
}

async function saveEdit(event) {
  event.preventDefault();
  if (!editing) return;
  try {
    await api(`/api/afspraken/${encodeURIComponent(editing.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ clientName: $('edit-name').value, notes: $('edit-notes').value }),
    });
    $('edit-dialog').close();
    notice('Wijziging opgeslagen.');
    await loadAppointments();
  } catch (err) {
    const fields = err.body && err.body.fields;
    $('edit-error').textContent = fields ? Object.values(fields).join(' ') : err.message;
  }
}

async function loadAdmin() {
  $('admin-section').hidden = !me.isAdmin;
  if (!me.isAdmin) return;
  try {
    const { google } = await api('/api/admin/status');
    $('google-status').textContent = google.connected
      ? `gekoppeld (${google.account || 'onbekend account'})`
      : google.needsReconnect
        ? 'opnieuw koppelen nodig (agenda-toestemming ontbreekt)'
        : 'niet gekoppeld';
    $('google-connect').hidden = google.connected;
    $('google-disconnect').hidden = !google.connected;
  } catch (err) {
    $('google-status').textContent = err.message;
  }
}

async function startApp() {
  try {
    me = await api('/api/me');
  } catch (err) {
    if (err.status === 403) {
      await sb.auth.signOut();
      show('login');
      $('login-error').textContent = 'Dit account heeft geen toegang.';
    }
    return;
  }
  $('who-email').textContent = me.email;
  $('booker-email').textContent = me.bookerEmail;
  if ($('booking-frame').src !== me.bookingPageUrl) $('booking-frame').src = me.bookingPageUrl;
  $('booking-link').href = me.bookingPageUrl;
  show('app');
  await Promise.all([loadAppointments(), loadAdmin()]);
}

async function init() {
  const params = new URLSearchParams(location.search);
  if (params.has('google')) {
    notice(GOOGLE_MESSAGES[params.get('google')] || '');
    history.replaceState(null, '', location.pathname);
  }

  const cfg = await fetch('/api/config').then((r) => r.json());
  if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) {
    notice(`De app is nog niet volledig ingesteld (ontbreekt: ${cfg.missing.join(', ')}).`);
    return;
  }
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('login-error').textContent = '';
    const { error } = await sb.auth.signInWithPassword({
      email: $('login-email').value.trim(),
      password: $('login-password').value,
    });
    if (error) {
      $('login-error').textContent = 'Inloggen mislukt. Controleer e-mailadres en wachtwoord.';
      return;
    }
    $('login-password').value = '';
    await startApp();
  });

  $('logout').addEventListener('click', async () => {
    await sb.auth.signOut();
    me = null;
    Object.assign(cal, { appointments: [], byDay: new Map(), start: null, month: null });
    $('day-cols').replaceChildren();
    show('login');
  });

  $('refresh').addEventListener('click', loadAppointments);

  $('copy-email').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(me.bookerEmail);
      btn.textContent = 'Gekopieerd ✓ – plak met Ctrl+V';
    } catch {
      btn.textContent = me.bookerEmail; // klembord niet beschikbaar: toon het adres
    }
    setTimeout(() => (btn.textContent = 'E-mailadres kopiëren'), 4000);
  });

  $('search').addEventListener('input', runSearch);
  $('search').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('search').value = '';
      runSearch();
    }
  });

  // Kalendernavigatie
  const shiftMonth = (n) => {
    const [y, m] = parseKey(`${cal.month}-01`);
    cal.month = keyFromUtc(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
    renderMini();
  };
  $('mini-prev').addEventListener('click', () => shiftMonth(-1));
  $('mini-next').addEventListener('click', () => shiftMonth(1));
  $('today').addEventListener('click', () => selectDay(keyOf(new Date())));
  $('days-prev').addEventListener('click', () => selectDay(addDays(cal.start, -1)));
  $('days-next').addEventListener('click', () => selectDay(addDays(cal.start, 1)));
  let lastCols = visibleCols();
  window.addEventListener('resize', () => {
    if (cal.start && visibleCols() !== lastCols) {
      lastCols = visibleCols();
      renderDays();
    }
  });

  // Detailvenster
  $('detail-close').addEventListener('click', () => $('detail-dialog').close());
  $('detail-edit').addEventListener('click', () => {
    $('detail-dialog').close();
    openEdit(detail);
  });
  $('detail-delete').addEventListener('click', (e) => deleteAppointment(detail, e.currentTarget));
  $('edit-form').addEventListener('submit', saveEdit);
  $('edit-cancel').addEventListener('click', () => $('edit-dialog').close());

  $('google-connect').addEventListener('click', async () => {
    try {
      const { url } = await api('/api/admin/google/connect', { method: 'POST' });
      location.href = url;
    } catch (err) {
      notice(err.message);
    }
  });
  $('google-disconnect').addEventListener('click', async () => {
    if (!confirm('Google Agenda ontkoppelen? Afspraken zijn dan niet meer zichtbaar op deze pagina.')) return;
    try {
      await api('/api/admin/google/disconnect', { method: 'POST' });
      await loadAdmin();
    } catch (err) {
      notice(err.message);
    }
  });

  // Na boeken in de Google-pagina: lijst bijwerken als het venster weer focus krijgt, en elke minuut.
  window.addEventListener('focus', () => me && loadAppointments());
  setInterval(() => me && !document.hidden && loadAppointments(), 60 * 1000);

  const { data } = await sb.auth.getSession();
  if (data.session) await startApp();
  else show('login');
}

init();
