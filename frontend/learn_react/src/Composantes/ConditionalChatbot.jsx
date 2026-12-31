import { useLocation } from 'react-router-dom';
import Chatbot from './Chatbot';
import { useAuth } from '../context/AuthContext';

/**
 * Hides the floating chat on admin routes and for logged-in admin users.
 */
function ConditionalChatbot() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const role = user?.role ?? null;

  if (pathname.startsWith('/admin') || role === 'admin') {
    return null;
  }

  return <Chatbot />;
}

export default ConditionalChatbot;
