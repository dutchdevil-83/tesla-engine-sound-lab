import type { ComponentDetails, Progress, Task } from './types';

export const STORAGE_KEY = 'tesla-engine-sound-lab.progress';
export const COMPONENT_STATUSES = ['Researching', 'Required', 'Ordered', 'Received', 'Installed', 'Tested', 'Not required', 'Blocked'] as const;
export const SPEAKER_COLUMNS = ['Physical output', 'Input source', 'HPF/LPF', 'Polarity', 'Delay', 'Gain', 'Driver / protection', 'Phase', 'EQ', 'Measurement / reference'] as const;
export const COMMISSIONING_FIELDS = ['DSP model / revision', 'Firmware / PC-Tool', 'Baseline preset / checksum', 'Restore test / evidence', 'Before measurements', 'After measurements', 'Final preset / checksum', 'Warning audio / digital mute', 'Installer review / date'] as const;
export const blankProgress = (): Progress => ({
  schemaVersion: 4, reviewedTaskIds: [], taskNotes: {}, componentStatuses: {}, componentDetails: {},
  speakerMatrix: {}, commissioning: {}, updatedAt: new Date().toISOString(),
});

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function webUrl(value: string) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

function cleanDetails(d: Record<string, unknown>): ComponentDetails {
  const clean: ComponentDetails = {};
  for (const field of ['requiredQty', 'ownedQty'] as const) {
    const value = d[field];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) clean[field] = value;
  }
  if (d.priceEur === null || (typeof d.priceEur === 'number' && Number.isFinite(d.priceEur) && d.priceEur >= 0)) clean.priceEur = d.priceEur;
  for (const field of ['supplier', 'compatibilityNotes'] as const) {
    if (typeof d[field] === 'string') clean[field] = d[field];
  }
  if (typeof d.priceVerified === 'string' && (d.priceVerified === '' || /^\d{4}-\d{2}-\d{2}$/.test(d.priceVerified) && Number.isFinite(Date.parse(d.priceVerified)) && new Date(d.priceVerified).toISOString().slice(0, 10) === d.priceVerified)) clean.priceVerified = d.priceVerified;
  if (typeof d.url === 'string' && (d.url === '' || webUrl(d.url))) clean.url = d.url;
  return clean;
}

function knownText(input: Record<string, unknown>, known: readonly string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(input).filter((entry): entry is [string, string] =>
    known.includes(entry[0]) && typeof entry[1] === 'string'));
}

export function parseProgress(raw: string, validTaskIds: string[], validComponentIds: string[] = []): Progress {
  const value: unknown = JSON.parse(raw);
  if (!record(value) || typeof value.schemaVersion !== 'number' || ![1, 2, 3, 4].includes(value.schemaVersion)) {
    throw new Error('Niet-ondersteunde voortgangsversie.');
  }
  const taskIds = value.schemaVersion === 4 ? value.reviewedTaskIds : value.completedTaskIds;
  if (!Array.isArray(taskIds) || !record(value.taskNotes)) throw new Error('Ongeldige takenlijst.');
  if (value.schemaVersion >= 2 && !record(value.componentStatuses)) throw new Error('Ongeldige materiaalstatussen.');
  if (value.schemaVersion >= 3 && (!record(value.componentDetails) || !record(value.speakerMatrix))) throw new Error('Ongeldige materiaalgegevens of luidsprekermatrix.');
  if (value.schemaVersion === 4 && !record(value.commissioning)) throw new Error('Ongeldig inbedrijfstellingsrapport.');

  const result = blankProgress();
  result.reviewedTaskIds = [...new Set(taskIds.filter((id): id is string => typeof id === 'string' && validTaskIds.includes(id)))];
  result.taskNotes = knownText(value.taskNotes, validTaskIds);
  if (record(value.componentStatuses)) {
    result.componentStatuses = Object.fromEntries(Object.entries(knownText(value.componentStatuses, validComponentIds))
      .filter(([, status]) => COMPONENT_STATUSES.some(s => s === status)));
  }
  if (record(value.componentDetails)) {
    for (const [id, details] of Object.entries(value.componentDetails)) {
      if (validComponentIds.includes(id) && record(details)) result.componentDetails[id] = cleanDetails(details);
    }
  }
  if (record(value.speakerMatrix)) {
    const length = value.schemaVersion === 4 ? SPEAKER_COLUMNS.length : 6;
    const validRows = Object.entries(value.speakerMatrix).filter((entry): entry is [string, string[]] =>
      Array.isArray(entry[1]) && entry[1].length === length && entry[1].every(v => typeof v === 'string'));
    result.speakerMatrix = Object.fromEntries(validRows.map(([name, row]) => [name,
      [...row, ...Array<string>(SPEAKER_COLUMNS.length - length).fill('')]]));
  }
  if (record(value.commissioning)) result.commissioning = knownText(value.commissioning, COMMISSIONING_FIELDS);
  if (typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt))) result.updatedAt = value.updatedAt;
  return result;
}

export const completedCount = (tasks: Task[], done: string[]) => tasks.filter(t => done.includes(t.id)).length;
export const completionPercent = (tasks: Task[], done: string[]) => tasks.length ? Math.round(completedCount(tasks, done) * 100 / tasks.length) : 0;
export const remainingCost = (items: { priceEur: number | null; requiredQty: number; ownedQty: number; status?: string }[]) => items.reduce((sum, item) => sum + (item.status === 'Not required' ? 0 : (item.priceEur ?? 0) * Math.max(0, item.requiredQty - item.ownedQty)), 0);
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
