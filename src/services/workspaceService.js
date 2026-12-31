import { api } from './api';

export const fetchWorkspace = (signal) => api('/workspace', { signal });

export async function saveResource(collection, data, id, headers) {
  const path = '/' + collection + (id ? '/' + encodeURIComponent(id) : '');
  return (await api(path, { method: id ? 'PUT' : 'POST', body: data, headers })).item;
}

export const deleteResource = (collection, id, headers) => api('/' + collection + '/' + encodeURIComponent(id), { method: 'DELETE', headers });

export async function uploadDocument(file, fields) {
  const search = new URLSearchParams(Object.entries(fields).filter(([, value]) => value));
  const data = await api('/documents?' + search, {
    method: 'POST', body: file,
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }
  });
  return data.item;
}

export function readDocument(id, { preview = false, signal } = {}) {
  return api('/documents/' + encodeURIComponent(id) + '/content' + (preview ? '?preview=1' : ''), { responseType: 'blob', signal });
}

export function readDocumentText(id, signal) {
  return api('/documents/' + encodeURIComponent(id) + '/preview', { signal });
}
