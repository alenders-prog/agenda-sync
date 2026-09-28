// Boekingspagina: haalt vrije tijden op en verstuurt een boeking.
// Alle tekst wordt via textContent geplaatst (geen HTML-injectie).

const $ = (id) => document.getElementById(id);
let chosen = null;

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function loadSlots(message) {
  $('status').textContent = message || 'Beschikbaarheid laden…';
  $('days').replaceChildren();
  try {
    const res = await fetch('/api/slots', { headers: { Accept: 'application/json' } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    $('title').textContent = `Afspraak maken met ${data.ownerName}`;
    $('intro').textContent = `Een afspraak duurt ${data.durationMinutes} minuten. Kies hieronder een beschikbaar tijdstip.`;

    if (!data.days.length) {
      $('status').textContent = 'Er zijn op dit moment geen tijdstippen beschikbaar.';
      return;
    }
    $('status').textContent = message || '';
    for (const day of data.days) {
      const times = el('div', { className: 'times' });
      for (const slot of day.slots) {
        const btn = el('button', { type: 'button', className: 'slot', textContent: slot.label });
        btn.setAttribute('aria-pressed', 'false');
        btn.addEventListener('click', () => choose(slot, day.label, btn));
        times.append(btn);
      }
      $('days').append(el('div', { className: 'day' }, [el('h3', { textContent: day.label }), times]));
    }
  } catch (err) {
    $('status').textContent = err.message || 'De beschikbaarheid kan nu niet worden geladen.';
  }
}

function choose(slot, dayLabel, btn) {
  document.querySelectorAll('.slot[aria-pressed="true"]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  btn.setAttribute('aria-pressed', 'true');
  chosen = { ...slot, text: `${dayLabel}, ${slot.label}` };
  $('chosen-label').textContent = chosen.text;
  $('form-section').hidden = false;
  $('form-error').textContent = '';
  $('name').focus();
}

function showFieldErrors(fields = {}) {
  for (const name of ['name', 'email']) {
    $(`${name}-error`).textContent = fields[name] || '';
    $(name).setAttribute('aria-invalid', fields[name] ? 'true' : 'false');
  }
}

async function submit(event) {
  event.preventDefault();
  if (!chosen) return;
  showFieldErrors();
  $('form-error').textContent = '';
  $('submit').disabled = true;
  $('submit').textContent = 'Bezig met boeken…';

  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: chosen.start,
        end: chosen.end,
        name: $('name').value,
        email: $('email').value,
        website: $('website').value,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 201) {
      $('done-label').textContent = chosen.text;
      $('slots-section').hidden = true;
      $('form-section').hidden = true;
      $('done-section').hidden = false;
      return;
    }
    if (res.status === 400 && data.fields) {
      showFieldErrors(data.fields);
      if (data.fields.slot) $('form-error').textContent = data.fields.slot;
      return;
    }
    if (res.status === 409) {
      chosen = null;
      $('form-section').hidden = true;
      await loadSlots(data.error);
      return;
    }
    $('form-error').textContent = data.error || 'De boeking is niet gelukt. Probeer het opnieuw.';
  } catch {
    $('form-error').textContent = 'Geen verbinding. Controleer je internet en probeer het opnieuw.';
  } finally {
    $('submit').disabled = false;
    $('submit').textContent = 'Afspraak bevestigen';
  }
}

$('booking-form').addEventListener('submit', submit);
$('change').addEventListener('click', () => {
  $('form-section').hidden = true;
  document.querySelector('.slot[aria-pressed="true"]')?.focus();
});
loadSlots();
