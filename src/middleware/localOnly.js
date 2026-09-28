// Beheer-routes (koppelen van agenda's, bezet-overzicht) mogen voorlopig alleen
// vanaf deze computer worden aangeroepen. Zo kan een bezoeker van de latere
// boekingspagina nooit zijn eigen account koppelen of jouw bezette tijden
// opvragen. Vervang dit door echte beheerders-login zodra de app online gaat.

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function localOnly(req, res, next) {
  if (!LOOPBACK.has(req.socket.remoteAddress)) {
    return res.status(403).send('Alleen toegankelijk vanaf de lokale computer.');
  }
  // Tegen CSRF: een andere website in je browser mag geen beheeracties starten.
  const origin = req.get('origin');
  if (req.method !== 'GET' && origin && originHost(origin) !== req.get('host')) {
    return res.status(403).send('Verzoek van een andere website geweigerd.');
  }
  next();
}

function originHost(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return null; // bijv. Origin: null
  }
}

module.exports = { localOnly };
