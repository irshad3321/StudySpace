export const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export async function api(path, options = {}) {
  const { method = 'GET', body, headers: customHeaders, signal, responseType } = options;
  const token = localStorage.getItem('studyspace_token');
  const headers = { ...customHeaders };
  if (token) headers.Authorization = 'Bearer ' + token;
  const sendJson = body !== undefined && !headers['Content-Type'];
  if (sendJson) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(API_ROOT + '/api' + path, {
      method, signal, credentials: 'include', headers,
      body: sendJson ? JSON.stringify(body) : body
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not reach LIFE OS. Check your connection and try again.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(new Error(data.message || 'The request could not be completed.'), { status: response.status });
  }
  if (responseType === 'blob') return response.blob();
  return response.status === 204 ? undefined : response.json();
}
