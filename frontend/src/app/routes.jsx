import { Navigate } from 'react-router';
import { LoginPage } from '../features/auth/UI/pages/LoginPage.jsx';
import { RegisterPage } from '../features/auth/UI/pages/RegisterPage.jsx';
import { GuestRoute, ProtectedRoute, SessionGate } from '../features/auth/UI/components/SessionGate.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import { ChatPage } from '../features/chat/UI/ChatPage.jsx';

export const routes = [
  {
    element: <SessionGate />,
    children: [
      { path: '/', element: <Navigate to="/chat" replace /> },
      {
        element: <GuestRoute />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/account', element: <Navigate to="/chat" replace /> },
          { path: '/chat/:conversationId?', element: <ChatPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
