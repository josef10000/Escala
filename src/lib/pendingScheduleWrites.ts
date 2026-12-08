import { jsonValuesEqual } from '../utils/jsonEquality';
import type { ShiftAssignment } from '../types';
import type { ScheduleCellChanges } from '../utils/scheduleCellChanges';

export interface ScheduleStoreData {
  assignments?: ShiftAssignment[];
  weekendAssignments?: Record<string, Record<string, string>>;
  cellChanges?: ScheduleCellChanges;
  [field: string]: unknown;
}

export interface PendingScheduleWrite {
  assignments: Record<string, ShiftAssignment | null>;
  weekend: Record<string, Record<string, string | null>>;
  fields: ScheduleStoreData;
}

export const PENDING_SCHEDULE_KEY = 'escalapro_pending_schedule_write_v1';

export function readPendingScheduleWrite(): PendingScheduleWrite | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_SCHEDULE_KEY) || 'null');
    return value && value.assignments && value.weekend && value.fields ? value : null;
  } catch {
    return null;
  }
}

export function storePendingScheduleWrite(pending: PendingScheduleWrite | null): void {
  if (pending) localStorage.setItem(PENDING_SCHEDULE_KEY, JSON.stringify(pending));
  else localStorage.removeItem(PENDING_SCHEDULE_KEY);
}

export function mergePendingScheduleWrite(
  pending: PendingScheduleWrite | null,
  previous: ScheduleStoreData,
  updates: ScheduleStoreData,
): PendingScheduleWrite {
  const next: PendingScheduleWrite = {
    assignments: { ...pending?.assignments },
    weekend: { ...pending?.weekend },
    fields: { ...pending?.fields },
  };
  if (updates.assignments) {
    const before = new Map((previous.assignments || []).map(assignment => [assignment.id, assignment]));
    const after = new Map(updates.assignments.map(assignment => [assignment.id, assignment]));
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      if (!jsonValuesEqual(before.get(id), after.get(id))) {
        next.assignments[id] = after.get(id) || null;
      }
    }
  }
  if (updates.weekendAssignments) {
    const before = previous.weekendAssignments || {};
    const after = updates.weekendAssignments;
    for (const date of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const slots = { ...next.weekend[date] };
      for (const column of new Set([...Object.keys(before[date] || {}), ...Object.keys(after[date] || {})])) {
        if (before[date]?.[column] !== after[date]?.[column]) {
          slots[column] = after[date]?.[column] ?? null;
        }
      }
      if (Object.keys(slots).length > 0) next.weekend[date] = slots;
    }
  }
  const { assignments, weekendAssignments, cellChanges, ...fields } = updates;
  next.fields = { ...next.fields, ...fields };
  if (cellChanges) {
    next.fields.cellChanges = { ...next.fields.cellChanges, ...cellChanges };
  }
  return next;
}

/** Overlay only edited records, preserving other users' changes in the cloud snapshot. */
export function applyPendingScheduleWrite(
  remote: ScheduleStoreData,
  pending: PendingScheduleWrite | null,
): ScheduleStoreData {
  if (!pending) return remote;
  const merged = { ...remote, ...pending.fields };
  if (pending.fields.cellChanges) {
    merged.cellChanges = { ...remote.cellChanges, ...pending.fields.cellChanges };
  }
  if (Object.keys(pending.assignments).length > 0) {
    const assignments = new Map((remote.assignments || []).map(assignment => [assignment.id, assignment]));
    for (const [id, assignment] of Object.entries(pending.assignments)) {
      if (assignment) assignments.set(id, assignment);
      else assignments.delete(id);
    }
    merged.assignments = [...assignments.values()];
  }
  if (Object.keys(pending.weekend).length > 0) {
    merged.weekendAssignments = { ...remote.weekendAssignments };
    for (const [date, changes] of Object.entries(pending.weekend)) {
      const slots = { ...merged.weekendAssignments[date] };
      for (const [column, value] of Object.entries(changes)) {
        if (value === null) delete slots[column];
        else slots[column] = value;
      }
      merged.weekendAssignments[date] = slots;
    }
  }
  return merged;
}

/** A write in flight must not acknowledge edits made after it started. */
export function acknowledgePendingScheduleWrite(
  current: PendingScheduleWrite,
  saved: PendingScheduleWrite,
): PendingScheduleWrite | null {
  const remaining: PendingScheduleWrite = {
    assignments: { ...current.assignments },
    weekend: Object.fromEntries(Object.entries(current.weekend).map(([date, slots]) => [date, { ...slots }])),
    fields: { ...current.fields },
  };
  const removeMatching = (target: Record<string, unknown>, written: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(written)) {
      if (jsonValuesEqual(target[key], value)) delete target[key];
    }
  };
  removeMatching(remaining.assignments, saved.assignments);
  for (const [date, slots] of Object.entries(saved.weekend)) {
    if (!remaining.weekend[date]) continue;
    removeMatching(remaining.weekend[date], slots);
    if (Object.keys(remaining.weekend[date]).length === 0) delete remaining.weekend[date];
  }
  const { cellChanges, ...fields } = saved.fields;
  removeMatching(remaining.fields, fields);
  if (remaining.fields.cellChanges && cellChanges) {
    remaining.fields.cellChanges = { ...remaining.fields.cellChanges };
    removeMatching(remaining.fields.cellChanges, cellChanges);
    if (Object.keys(remaining.fields.cellChanges).length === 0) delete remaining.fields.cellChanges;
  }
  const hasChanges = Object.keys(remaining.assignments).length > 0 ||
    Object.keys(remaining.weekend).length > 0 ||
    Object.keys(remaining.fields).some(field => field !== 'updatedAt' && field !== 'lastUpdatedBy');
  return hasChanges ? remaining : null;
}

export function pendingSchedulePayload(remote: ScheduleStoreData, pending: PendingScheduleWrite): ScheduleStoreData {
  const merged = applyPendingScheduleWrite(remote, pending);
  return {
    ...pending.fields,
    ...(Object.keys(pending.assignments).length > 0 ? { assignments: merged.assignments } : {}),
    ...(Object.keys(pending.weekend).length > 0 ? { weekendAssignments: merged.weekendAssignments } : {}),
  };
}
