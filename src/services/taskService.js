import { api } from './api';

export const fetchTasksAPI = async (signal, headers) => (await api('/tasks', { signal, headers })).tasks;
export const createTaskAPI = async (body, headers) => (await api('/tasks', { method: 'POST', body, headers })).task;
export const updateTaskAPI = async (id, body, headers) => (await api('/tasks/' + id, { method: 'PUT', body, headers })).task;
export const deleteTaskAPI = (id) => api('/tasks/' + id, { method: 'DELETE' });
export const syncTasksAPI = async (tasks, signal) => (await api('/tasks/sync', { method: 'POST', body: { tasks }, signal })).tasks;
