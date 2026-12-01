import { randomUUID } from 'node:crypto';

export function publicationItems(data, playlist) {
  return playlist.items.map(({ id, seconds }) => {
    const media = data.media.find(item => item.id === id);
    if (media) return { id, type: media.type, name: media.name, revision: media.objectId, seconds };
    const menu = data.menus.find(item => item.id === id);
    if (!menu) throw new RangeError('Een item bestaat niet meer.');
    return { ...menu, type: 'menu', seconds };
  });
}

export function makeRelease(data, playlist) {
  const mediaIds = new Set(playlist.items.map(item => item.id));
  if (data.media.filter(item => mediaIds.has(item.id)).reduce((sum, item) => sum + item.size, 0) > 160 * 1024 * 1024) {
    throw new RangeError('De media van één publicatie mogen samen maximaal 160 MB groot zijn.');
  }
  return { version: randomUUID(), time: Date.now(), name: playlist.name, items: publicationItems(data, playlist) };
}

export const defaultGroups = [
  { id: 'pi', name: 'Raspberry Pi', screens: ['pi-1', 'pi-2'] },
  { id: 'wyse', name: 'Dell Wyse', screens: ['wyse-1', 'wyse-2', 'wyse-3'] }
];

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function scheduleWindows({ days, start, end }) {
  const from = minutes(start), to = minutes(end);
  return days.flatMap(day => from < to
    ? [[day, from, to]]
    : [[day, from, 1440], [(day + 1) % 7, 0, to]]);
}

export function activeSchedule(state, screen, now = new Date()) {
  const parts = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  const day = weekdays.indexOf(parts.weekday), minute = Number(parts.hour) * 60 + Number(parts.minute);
  return state.schedules?.find(rule => rule.screens.includes(screen) &&
    scheduleWindows(rule).some(([d, start, end]) => d === day && minute >= start && minute < end));
}

export function effectiveRelease(state, screen, now) {
  return activeSchedule(state, screen, now)?.release ?? state.releases[screen];
}

export function replaceMedia(data, target, object) {
  const item = data.media.find(entry => entry.id === target);
  if (!item) throw new RangeError('Het oorspronkelijke mediabestand bestaat niet meer.');
  if (item.objectId === object.id) return;
  if (data.media.some(entry => entry.id === object.id || entry.objectId === object.id) || target === object.id) {
    throw new RangeError('Dit uploadbestand is al in gebruik.');
  }
  Object.assign(item, { objectId: object.id, type: object.type, size: object.size });
  const releases = [...Object.values(data.releases), ...(data.schedules ?? []).map(rule => rule.release)];
  for (const release of releases) {
    if (!release.items.some(entry => entry.id === target)) continue;
    const mediaIds = new Set(release.items.filter(entry => entry.type !== 'menu').map(entry => entry.id));
    if (data.media.filter(entry => mediaIds.has(entry.id)).reduce((sum, entry) => sum + entry.size, 0) > 160 * 1024 * 1024) {
      throw new RangeError('Door deze vervanging zou een publicatie groter worden dan 160 MB.');
    }
    release.items = release.items.map(entry => entry.id === target
      ? { ...entry, name: item.name, type: item.type, revision: object.id } : entry);
    release.version = randomUUID();
    release.time = Date.now();
  }
}
