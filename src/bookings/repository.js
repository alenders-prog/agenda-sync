// Boekingen in Supabase. De tabel heeft een exclusion constraint die
// overlappende actieve boekingen weigert (zie supabase/schema.sql).

const { getSupabase } = require('../db/supabase');

const PENDING_TTL_MS = 5 * 60 * 1000;

class SlotTakenError extends Error {
  constructor() {
    super('Dit tijdstip is zojuist door iemand anders geboekt.');
    this.code = 'SLOT_TAKEN';
  }
}

/** Een "pending" boeking die door een crash nooit is afgerond, geeft het tijdstip na 5 min vrij. */
async function expireStalePending() {
  const { error } = await getSupabase()
    .from('bookings')
    .update({ status: 'failed', updated_at: new Date().toISOString() })
    .eq('status', 'pending')
    .lt('created_at', new Date(Date.now() - PENDING_TTL_MS).toISOString());
  if (error) throw new Error(`Opschonen boekingen mislukt: ${error.message}`);
}

/** Reserveert het tijdstip. Faalt met SlotTakenError als het al (deels) bezet is. */
async function insertPending({ start, end, name, email }) {
  const { data, error } = await getSupabase()
    .from('bookings')
    .insert({ slot_start: start.toISOString(), slot_end: end.toISOString(), name, email, status: 'pending' })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23P01') throw new SlotTakenError(); // exclusion_violation
    throw new Error(`Boeking opslaan mislukt: ${error.message}`);
  }
  return data.id;
}

async function setStatus(id, status, extra = {}) {
  const { error } = await getSupabase()
    .from('bookings')
    .update({ status, updated_at: new Date().toISOString(), ...extra })
    .eq('id', id);
  if (error) throw new Error(`Boekingstatus bijwerken mislukt: ${error.message}`);
}

const confirm = (id, outlookEventId) => setStatus(id, 'confirmed', { outlook_event_id: outlookEventId });
const markFailed = (id) => setStatus(id, 'failed');

/** Actieve boekingen (alleen tijden) die de periode raken. */
async function listActiveIntervals(from, to) {
  const { data, error } = await getSupabase()
    .from('bookings')
    .select('slot_start, slot_end')
    .in('status', ['pending', 'confirmed'])
    .lt('slot_start', to.toISOString())
    .gt('slot_end', from.toISOString());
  if (error) throw new Error(`Boekingen lezen mislukt: ${error.message}`);
  return data.map((b) => ({ start: new Date(b.slot_start), end: new Date(b.slot_end) }));
}

module.exports = { SlotTakenError, expireStalePending, insertPending, confirm, markFailed, listActiveIntervals };
