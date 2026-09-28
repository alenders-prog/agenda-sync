// Beheer-endpoints voor de Outlook-kant (alleen lokaal):
//   GET  /admin/microsoft/status       -> gekoppeld account en agenda
//   GET  /admin/microsoft/events       -> blokken en boekingen in de agenda
//   POST /admin/microsoft/publish      -> vrije blokken naar Outlook publiceren
//   GET  /admin/microsoft/permissions  -> met wie de agenda gedeeld is
//   POST /admin/microsoft/share        -> agenda delen (email, role)

const express = require('express');
const microsoft = require('../microsoft/client');
const outlook = require('../microsoft/calendar');
const { publish, getLastResult } = require('../sync/publish');
const google = require('../google/client');
const { localOnly } = require('../middleware/localOnly');

const router = express.Router();
router.use('/admin/microsoft', localOnly);

async function requireMicrosoft(req, res, next) {
  try {
    if (!(await microsoft.getAccount())) {
      return res.status(409).json({ error: 'Microsoft 365 is nog niet gekoppeld. Ga naar /auth/microsoft.' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

router.get('/admin/microsoft/status', requireMicrosoft, async (req, res, next) => {
  try {
    const me = await outlook.getMe();
    const calendar = await outlook.ensureCalendar();
    res.json({ account: me.userPrincipalName, name: me.displayName, calendar, lastPublish: getLastResult() });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/microsoft/events', requireMicrosoft, async (req, res, next) => {
  try {
    const { id } = await outlook.ensureCalendar();
    const from = new Date();
    const to = new Date(from.getTime() + 35 * 24 * 60 * 60 * 1000);
    const events = await outlook.listEvents(id, from, to);
    res.json({
      count: events.length,
      blocks: events.filter((e) => e.kind === 'block').length,
      bookings: events.filter((e) => e.kind === 'booking'),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/microsoft/publish', requireMicrosoft, async (req, res, next) => {
  try {
    if (!(await google.isConnected())) {
      return res.status(409).json({ error: 'Google Agenda is nog niet gekoppeld.' });
    }
    res.json(await publish());
  } catch (err) {
    next(err);
  }
});

router.get('/admin/microsoft/permissions', requireMicrosoft, async (req, res, next) => {
  try {
    const { id } = await outlook.ensureCalendar();
    res.json(await outlook.listPermissions(id));
  } catch (err) {
    next(err);
  }
});

router.post(
  '/admin/microsoft/share',
  express.urlencoded({ extended: false }),
  requireMicrosoft,
  async (req, res, next) => {
    const email = String(req.body.email || '').trim();
    const role = String(req.body.role || 'write');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).json({ error: 'Ongeldig e-mailadres.' });
    }
    if (!['freeBusyRead', 'limitedRead', 'read', 'write'].includes(role)) {
      return res.status(400).json({ error: 'Ongeldige rol.' });
    }
    try {
      const { id } = await outlook.ensureCalendar();
      const permission = await outlook.sharePermission(id, email, role);
      res.json({
        shared: permission.emailAddress,
        role: permission.role,
        allowedRoles: permission.allowedRoles,
        isInsideOrganization: permission.isInsideOrganization,
        note:
          role === 'write' && permission.role !== 'write'
            ? 'Microsoft stond "kan bewerken" niet toe voor dit adres; zie allowedRoles.'
            : undefined,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
