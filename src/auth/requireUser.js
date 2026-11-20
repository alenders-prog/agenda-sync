// Controleert de Supabase-login (Bearer-token) en de lijst met toegestane adressen.
// Docs: https://supabase.com/docs/reference/javascript/auth-getuser

const { getSupabase, isSupabaseConfigured } = require('../db/supabase');
const { config } = require('../config');

function roleFor(email) {
  if (config.access.admins.includes(email)) return 'admin';
  if (config.access.users.includes(email)) return 'user';
  return null;
}

async function requireUser(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Niet ingelogd.' });
  if (!isSupabaseConfigured()) return res.status(503).json({ error: 'Inloggen is nog niet ingesteld.' });

  try {
    const { data, error } = await getSupabase().auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'Sessie verlopen. Log opnieuw in.' });

    const email = (data.user.email || '').toLowerCase();
    const role = roleFor(email);
    // Ook met een geldig Supabase-account: alleen adressen op de lijst.
    if (!role) return res.status(403).json({ error: 'Geen toegang met dit account.' });

    req.user = { email, isAdmin: role === 'admin' };
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) return res.status(403).json({ error: 'Alleen voor beheerders.' });
  next();
}

module.exports = { requireUser, requireAdmin, roleFor };
