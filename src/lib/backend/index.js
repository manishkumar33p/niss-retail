import { firebaseBackend } from './firebase.js';

/** Live Firebase backend */
export function getBackend() {
  return Promise.resolve(firebaseBackend);
}
