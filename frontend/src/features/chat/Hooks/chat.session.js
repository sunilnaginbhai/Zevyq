import { store } from '../../../app/store.js';
import { authApi } from '../../auth/Hooks/session.js';
import { sessionCleared } from '../../auth/State/auth.slice.js';
import { createChatApi } from '../API/chat.api.js';

export const chatApi = createChatApi({
  client: authApi.protectedClient,
  getAccessToken: () => store.getState().auth.accessToken,
  refreshSession: authApi.refresh,
  onExpired: () => store.dispatch(sessionCleared('Your session has expired. Please sign in again.')),
});
