import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/State/auth.slice.js';
import chatReducer from '../features/chat/State/chat.slice.js';

export const store = configureStore({
  reducer: { auth: authReducer, chat: chatReducer },
  // Access tokens are intentionally kept out of browser storage and production devtools.
  devTools: import.meta.env.DEV,
});
