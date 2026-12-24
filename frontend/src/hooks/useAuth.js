import { useSyncExternalStore } from 'react';
import { authApi } from '../services/index.js';

export function useAuth() {
  return useSyncExternalStore(authApi.subscribe, authApi.session, () => null);
}
