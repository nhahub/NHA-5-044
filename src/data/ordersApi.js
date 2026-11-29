import { storeRequest } from './api.js';

export function requestOrders(user, path = '', { order, signal } = {}) {
  return storeRequest('/orders' + path, { user, method: order ? 'POST' : 'GET', body: order, signal });
}

export function createPaymentSession(user, order, { signal } = {}) {
  return storeRequest('/payments/session', { user, method: 'POST', body: order, signal });
}

export function confirmPaymentSession(user, payload, { signal } = {}) {
  return storeRequest('/payments/confirm', { user, method: 'POST', body: payload, signal });
}
