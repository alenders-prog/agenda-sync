// Beheer-endpoints om te controleren dat het uitlezen van Google Agenda werkt.
//   GET /admin/google/busy?days=7 -> bezette intervallen (alleen start/eind)
//   GET /admin/availability       -> berekende vrije blokken per dag

const express = require('express');
const { getBusyIntervals } = require('../google/freebusy');
const { getAvailableSlots } = require('../availability');
const { groupSlotsByDay } = require('../availability/format');
const google = require('../google/client');
const { config } = require('../config');
const { localOnly } = require('../middleware/localOnly');

const router = express.Router();
router.use('/admin', localOnly);

const formatter = new Intl.DateTimeFormat('nl-NL', {
  timeZone: config.timeZone,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

async function requireGoogle(req, res, next) {
  try {
    if (!(await google.isConnected())) {
      return res.status(409).json({ error: 'Google Agenda is nog niet gekoppeld. Ga naar /auth/google.' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

router.get('/admin/google/busy', requireGoogle, async (req, res, next) => {
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 60);
  const timeMin = new Date();
  const timeMax = new Date(timeMin.getTime() + days * 24 * 60 * 60 * 1000);

  try {
    const busy = await getBusyIntervals(timeMin, timeMax);
    res.json({
      timeZone: config.timeZone,
      calendars: config.google.calendarIds,
      from: timeMin.toISOString(),
      to: timeMax.toISOString(),
      count: busy.length,
      busy: busy.map((b) => ({
        start: b.start.toISOString(),
        end: b.end.toISOString(),
        label: `${formatter.format(b.start)} – ${formatter.format(b.end)}`,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/availability', requireGoogle, async (req, res, next) => {
  try {
    const slots = await getAvailableSlots();
    res.json({ timeZone: config.timeZone, count: slots.length, days: groupSlotsByDay(slots) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
