import { useEffect } from 'react';
import { api } from '../config/api';

/**
 * React route `/auth/google` — immediately sends the browser to Laravel Socialite.
 */
function GoogleAuthRedirect() {
  useEffect(() => {
    window.location.replace(api.googleAuth);
  }, []);

  return null;
}

export default GoogleAuthRedirect;
