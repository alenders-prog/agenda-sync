// Boekingsflow (fase 7):
//  1. opnieuw controleren of het tijdstip nog vrij is (Google, Outlook, database);
//  2. tijdstip reserveren in de database – de exclusion constraint laat bij
//     gelijktijdige verzoeken er precies één slagen;
//  3. Outlook-event aanmaken en het "Beschikbaar"-blok verwijderen;
//  4. boeking bevestigen, of bij een fout vrijgeven.

const { getAvailableSlots } = require('../availability');
const { isSlotAvailable } = require('./validate');
const repo = require('./repository');
const microsoft = require('../microsoft/client');
const outlook = require('../microsoft/calendar');
const { config } = require('../config');

class BookingError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function bookSlot({ start, end, name, email }) {
  const outlookConnected = Boolean(await microsoft.getAccount());
  if (!outlookConnected && config.booking.requireOutlook) {
    throw new BookingError('UNAVAILABLE', 'Boeken is op dit moment niet mogelijk.');
  }

  await repo.expireStalePending();

  // Stap 1: actuele controle.
  const slots = await getAvailableSlots();
  if (!isSlotAvailable(slots, start, end)) {
    throw new BookingError('SLOT_TAKEN', 'Dit tijdstip is niet meer beschikbaar.');
  }

  // Stap 2: atomaire reservering.
  const bookingId = await repo.insertPending({ start, end, name, email });

  // Stap 3 + 4.
  try {
    let eventId = null;
    if (outlookConnected) {
      const { id: calendarId } = await outlook.ensureCalendar();
      const event = await outlook.createBooking(calendarId, { start, end, name, email, bookingId });
      eventId = event.id;
      await outlook.deleteBlocksOverlapping(calendarId, start, end);
    } else {
      console.warn(`Boeking ${bookingId} alleen in database opgeslagen (Outlook niet gekoppeld, testmodus).`);
    }
    await repo.confirm(bookingId, eventId);
    return { bookingId, start, end };
  } catch (err) {
    await repo.markFailed(bookingId).catch((e) => console.error('Vrijgeven mislukt:', e.message));
    throw err;
  }
}

module.exports = { bookSlot, BookingError };
