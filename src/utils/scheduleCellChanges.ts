import type { Department, ShiftAssignment, ShiftType } from '../types';

export interface ScheduleCellChange {
  before: string;
  after: string;
  changedAt: string;
  changedBy: string;
}

export type ScheduleCellChanges = Record<string, ScheduleCellChange>;

export function scheduleCellKey(providerId: string, date: string): string {
  return `${providerId}:${date}`;
}

export function describeScheduleChange(change: ScheduleCellChange): string {
  const date = new Date(change.changedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return `Última alteração\nAntes: ${change.before}\nDepois: ${change.after}\n${change.changedBy} · ${date}`;
}

export function collectAssignmentChanges(
  previous: ShiftAssignment[],
  next: ShiftAssignment[],
  shiftTypes: ShiftType[],
  departments: Department[],
  changedAt: string,
  changedBy: string,
): ScheduleCellChanges {
  const statesFor = (assignments: ShiftAssignment[]) => {
    const cells = new Map<string, string[]>();
    for (const assignment of assignments) {
      if (!assignment.providerId) continue;
      const key = scheduleCellKey(assignment.providerId, assignment.date);
      const type = shiftTypes.find(type => type.id === assignment.shiftTypeId);
      const department = departments.find(department => department.id === assignment.departmentId);
      const statusLabels: Record<ShiftAssignment['status'], string> = {
        confirmed: 'Confirmado', pending: 'Pendente', swapped: 'Trocado', absent: 'Ausente',
      };
      const parts = [
        type ? `${type.name} (${type.code})` : assignment.shiftTypeId,
        assignment.workModality === 'home_office' ? 'Home office' : 'Presencial',
        department?.name || assignment.departmentId,
        statusLabels[assignment.status] || assignment.status,
        assignment.acknowledgedByProvider ? 'Ciência registrada' : 'Aguardando ciência',
      ];
      if (assignment.notes?.trim()) parts.push(`Observação: ${assignment.notes.trim()}`);
      const states = cells.get(key) || [];
      states.push(parts.join(' · '));
      cells.set(key, states);
    }
    return new Map([...cells].map(([key, states]) => [key, states.sort().join(' / ')]));
  };
  const beforeStates = statesFor(previous);
  const afterStates = statesFor(next);
  const changes: ScheduleCellChanges = {};
  for (const key of new Set([...beforeStates.keys(), ...afterStates.keys()])) {
    const before = beforeStates.get(key) || 'Sem escala';
    const after = afterStates.get(key) || 'Sem escala';
    if (before !== after) changes[key] = { before, after, changedAt, changedBy };
  }
  return changes;
}

export function collectWeekendChanges(
  previous: Record<string, Record<string, string>>,
  next: Record<string, Record<string, string>>,
  changedAt: string,
  changedBy: string,
): ScheduleCellChanges {
  const changes: ScheduleCellChanges = {};
  for (const date of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    const beforeSlots = previous[date] || {};
    const afterSlots = next[date] || {};
    for (const column of new Set([...Object.keys(beforeSlots), ...Object.keys(afterSlots)])) {
      const before = beforeSlots[column]?.trim() || 'Sem escala';
      const after = afterSlots[column]?.trim() || 'Sem escala';
      if (before !== after) {
        changes[scheduleCellKey(`weekend-${column}`, date)] = { before, after, changedAt, changedBy };
      }
    }
  }
  return changes;
}

/** An explicitly cleared month remains present through its saved cell changes. */
export function hasStoredScheduleMonth(
  assignments: ShiftAssignment[],
  changes: ScheduleCellChanges,
  month: string,
): boolean {
  return assignments.some(assignment => assignment.date.startsWith(`${month}-`)) ||
    Object.keys(changes).some(key => !key.startsWith('weekend-') && key.includes(`:${month}-`));
}
