import { api } from './api';

export const goalsHeaders = (token) => token ? { 'X-Goals-Access': token } : undefined;

export const fetchGoalAccessStatus = (signal) => api('/goals/access', { signal });

export const unlockGoalAccess = (password, signal) => api('/goals/access/unlock', {
  method: 'POST', body: { password }, signal
});

export const setGoalPassword = (password, accountPassword, signal) => api('/goals/access/password', {
  method: 'POST', body: { password, accountPassword }, signal
});

export const revokeGoalAccess = (token) => api('/goals/access', {
  method: 'DELETE', headers: goalsHeaders(token)
});

export const fetchGoals = async (token, signal) => (await api('/goals', { headers: goalsHeaders(token), signal })).items;
