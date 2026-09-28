// Groepeert vrije blokken per dag met Nederlandse labels. Bevat uitsluitend
// begin- en eindtijden van boekbare blokken.

const { config } = require('../config');

const dayFormatter = new Intl.DateTimeFormat('nl-NL', {
  timeZone: config.timeZone,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const timeFormatter = new Intl.DateTimeFormat('nl-NL', {
  timeZone: config.timeZone,
  hour: '2-digit',
  minute: '2-digit',
});

function groupSlotsByDay(slots) {
  const days = [];
  for (const slot of slots) {
    let day = days[days.length - 1];
    if (!day || day.date !== slot.date) {
      day = { date: slot.date, label: dayFormatter.format(slot.start), slots: [] };
      days.push(day);
    }
    day.slots.push({
      start: slot.start.toISOString(),
      end: slot.end.toISOString(),
      label: `${timeFormatter.format(slot.start)} – ${timeFormatter.format(slot.end)}`,
    });
  }
  return days;
}

module.exports = { groupSlotsByDay, dayFormatter, timeFormatter };
