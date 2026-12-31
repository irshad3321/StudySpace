import { api } from './api';

export const fetchNotesAPI = async (signal) => (await api('/notes', { signal })).notes;
export const createNoteAPI = async (body) => (await api('/notes', { method: 'POST', body })).note;
export const updateNoteAPI = async (id, body) => (await api('/notes/' + id, { method: 'PUT', body })).note;
export const deleteNoteAPI = (id) => api('/notes/' + id, { method: 'DELETE' });
export const syncNotesAPI = async (notes, signal) => (await api('/notes/sync', { method: 'POST', body: { notes }, signal })).notes;
