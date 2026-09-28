// Invoercontrole voor boekingen (pure functies, getest in test/booking.test.js).

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function validateBookingInput(body) {
  const errors = {};
  const name = String(body.name ?? '').trim().replace(/\s+/g, ' ');
  const email = String(body.email ?? '').trim().toLowerCase();
  const start = new Date(String(body.start ?? ''));
  const end = new Date(String(body.end ?? ''));

  if (name.length < 2 || name.length > 100) errors.name = 'Vul je naam in (2–100 tekens).';
  if (email.length > 254 || !EMAIL.test(email)) errors.email = 'Vul een geldig e-mailadres in.';
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    errors.slot = 'Kies een tijdstip.';
  }
  // Honeypot: onzichtbaar veld dat alleen bots invullen.
  const isBot = Boolean(String(body.website ?? '').trim());

  return { ok: Object.keys(errors).length === 0, errors, isBot, value: { name, email, start, end } };
}

/** Het gevraagde blok moet exact overeenkomen met een actueel vrij blok. */
function isSlotAvailable(slots, start, end) {
  return slots.some((s) => s.start.getTime() === start.getTime() && s.end.getTime() === end.getTime());
}

module.exports = { validateBookingInput, isSlotAvailable };
