import { readSaved, save } from './story';

const KEY = 'kahaniyaa.session';

// { token, user } for an account, { token } for a visitor on the free trial, or null
let session = readSaved(KEY, null);
const listeners = new Set();

export const getSession = () => session;

export const setSession = (next) => {
  session = next;
  save(KEY, next);
  listeners.forEach((listener) => listener());
};

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
