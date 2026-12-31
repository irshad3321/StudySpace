export function localDate(value = new Date()) {
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-');
}

export const onDate = (key) => new Date(key + 'T12:00:00');

export function shiftDate(key, days) {
  const date = onDate(key);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function formatDate(key, options = { month: 'short', day: 'numeric' }) {
  return key ? onDate(key).toLocaleDateString(undefined, options) : '';
}

export function formatTime(time) {
  return time ? new Date('2000-01-01T' + time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'All day';
}

export function agendaEntries(workspace, tasks) {
  return [
    ...workspace.events.map((item) => ({ ...item, kind: 'event', color: item.color || 'violet' })),
    ...workspace.meetings.map((item) => ({ ...item, kind: 'meeting', color: 'blue' })),
    ...tasks.filter((task) => task.deadline).map((task) => ({
      ...task, kind: 'task', date: task.deadline, endDate: null, startTime: '', color: 'amber'
    }))
  ].sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
}

export const onDay = (entry, day) => entry.date <= day && (entry.endDate || entry.date) >= day;

export function dashboardTaskCounts(tasks, today) {
  const pending = tasks.filter((task) => !task.completed && (task.date === today || task.deadline === today));
  const overdue = tasks.filter((task) => !task.completed &&
    ((task.date && task.date < today) || (task.deadline && task.deadline < today)));
  const finished = tasks.filter((task) => task.completed && (task.learnedDate || task.date) === today);
  return { pending, overdue, finished };
}
