// Openbare boekingspagina (fase 6 + 7). Toont uitsluitend vrije tijdstippen;
// nooit gegevens uit Google Agenda of andere boekingen.
//   GET  /boeken        -> boekingspagina
//   GET  /api/slots     -> vrije blokken per dag
//   POST /api/bookings  -> boeking plaatsen

const path = require('node:path');
const express = require('express');
const { getAvailableSlots } = require('../availability');
const { groupSlotsByDay } = require('../availability/format');
const { loadRules } = require('../availability/rules');
const { validateBookingInput } = require('../bookings/validate');
const { bookSlot } = require('../bookings/book');
const { isSupabaseConfigured } = require('../db/supabase');
const { config } = require('../config');

const router = express.Router();
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'public');

router.use('/static', express.static(PUBLIC_DIR, { index: false, maxAge: '1h' }));

router.get('/boeken', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'boeken.html'));
});

// Korte cache, zodat niet elke paginaweergave Google en Outlook bevraagt.
const SLOT_CACHE_MS = 60 * 1000;
let slotCache = null;

async function cachedSlots() {
  if (slotCache && slotCache.expires > Date.now()) return slotCache.slots;
  const slots = await getAvailableSlots();
  slotCache = { slots, expires: Date.now() + SLOT_CACHE_MS };
  return slots;
}

router.get('/api/slots', async (req, res) => {
  try {
    const slots = await cachedSlots();
    res.set('Cache-Control', 'no-store');
    res.json({
      ownerName: config.booking.ownerName,
      durationMinutes: loadRules().slotDurationMinutes,
      days: groupSlotsByDay(slots),
    });
  } catch (err) {
    console.error(err);
    res.status(503).json({ error: 'De beschikbaarheid kan nu niet worden geladen. Probeer het later opnieuw.' });
  }
});

// Eenvoudige limiet per IP-adres tegen misbruik.
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX = 10;
const attempts = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  attempts.set(ip, recent);
  return recent.length > RATE_MAX;
}

router.post('/api/bookings', express.json({ limit: '10kb' }), async (req, res) => {
  if (rateLimited(req.ip)) {
    return res.status(429).json({ error: 'Te veel pogingen. Probeer het later opnieuw.' });
  }
  if (!isSupabaseConfigured()) {
    return res.status(503).json({ error: 'Boeken is op dit moment niet mogelijk.' });
  }

  const input = validateBookingInput(req.body || {});
  if (input.isBot) return res.status(400).json({ error: 'Ongeldige aanvraag.' });
  if (!input.ok) return res.status(400).json({ error: 'Controleer de ingevulde gegevens.', fields: input.errors });

  try {
    const booking = await bookSlot(input.value);
    slotCache = null;
    res.status(201).json({ ok: true, start: booking.start.toISOString(), end: booking.end.toISOString() });
  } catch (err) {
    slotCache = null;
    if (err.code === 'SLOT_TAKEN') {
      return res.status(409).json({ error: 'Dit tijdstip is net geboekt of niet meer beschikbaar. Kies een ander tijdstip.' });
    }
    if (err.code === 'UNAVAILABLE') return res.status(503).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'De boeking is niet gelukt. Probeer het opnieuw.' });
  }
});

module.exports = router;
