import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, supabaseUrl, supabaseAnonKey } from '../supabaseClient';

const AuthContext = createContext(null);

const SESSION_KEY = 'visitrak_session';
const ADMIN_LOCAL_KEY = 'visitrak_admin_session';
const GUARD_LOCAL_KEY = 'visitrak_guard_session';

function saveSession(userData, remember, role) {
  // Always save to the specific tab
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(userData));

  // If remember me is clicked, save cross-tab persistent session
  if (remember) {
    if (role === 'admin') localStorage.setItem(ADMIN_LOCAL_KEY, JSON.stringify(userData));
    if (role === 'guard') localStorage.setItem(GUARD_LOCAL_KEY, JSON.stringify(userData));
  }
}

function clearSession() {
  // Clear the current tab's active session
  sessionStorage.removeItem(SESSION_KEY);

  // Also clear persistent sessions if they exist (so logout fully clears them)
  localStorage.removeItem(ADMIN_LOCAL_KEY);
  localStorage.removeItem(GUARD_LOCAL_KEY);
}

function loadSession() {
  // Priority 1: Current tab session ALWAYS wins (ensures tab isolation)
  const tabSession = sessionStorage.getItem(SESSION_KEY);
  if (tabSession) {
    const parsed = JSON.parse(tabSession);
    
    let shouldLogout = false;
    if (parsed.role === 'guard' && parsed.loginTime) {
      const lastMidnight = new Date();
      lastMidnight.setHours(0, 0, 0, 0);
      if (Date.now() - parsed.loginTime > 24 * 60 * 60 * 1000 || parsed.loginTime < lastMidnight.getTime()) {
        shouldLogout = true;
      }
    }

    if (shouldLogout) {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(GUARD_LOCAL_KEY);
      return null;
    }
    return parsed;
  }

  // Priority 2: New tab opened. Check localStorage intelligent fallback
  const isGuardRoute = window.location.pathname.startsWith('/guard');

  if (isGuardRoute) {
    const savedGuard = localStorage.getItem(GUARD_LOCAL_KEY);
    if (savedGuard) {
      const parsed = JSON.parse(savedGuard);
      
      let shouldLogout = false;
      if (parsed.loginTime) {
        const lastMidnight = new Date();
        lastMidnight.setHours(0, 0, 0, 0);
        if (Date.now() - parsed.loginTime > 24 * 60 * 60 * 1000 || parsed.loginTime < lastMidnight.getTime()) {
          shouldLogout = true;
        }
      }

      if (shouldLogout) {
        localStorage.removeItem(GUARD_LOCAL_KEY);
        return null;
      }
      sessionStorage.setItem(SESSION_KEY, savedGuard); // Restore to this tab
      return parsed;
    }
  } else {
    // Treat as admin/general pathway
    const savedAdmin = localStorage.getItem(ADMIN_LOCAL_KEY);
    if (savedAdmin) {
      sessionStorage.setItem(SESSION_KEY, savedAdmin); // Restore to this tab
      return JSON.parse(savedAdmin);
    }
  }

  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadSession());

  // Listen for logouts from other tabs
  useEffect(() => {
    const channel = new BroadcastChannel('visitrak_auth');

    channel.onmessage = (event) => {
      if (event.data.type === 'LOGOUT' && user && event.data.role === user.role) {
        clearSession();
        setUser(null);
      }
    };

    return () => channel.close();
  }, [user]);

  // Mark guard online in DB whenever they have an active session
  // (handles both fresh logins AND cached "Remember Me" sessions)
  useEffect(() => {
    if (!user || user.role !== 'guard') return;

    const syncOnlineStatus = async () => {
      let dbId = user.dbId;

      // Old cached sessions don't have dbId — fetch it using guardId
      if (!dbId && user.guardId) {
        const { data } = await supabase
          .from('guards')
          .select('guard_id')
          .eq('id_no', user.guardId)
          .single();
        if (data) {
          dbId = data.guard_id;
          // Patch the session so future calls have dbId
          const updated = { ...user, dbId: data.guard_id };
          setUser(updated);
          const tabSession = sessionStorage.getItem(SESSION_KEY);
          if (tabSession) sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
          
          const localGuard = localStorage.getItem(GUARD_LOCAL_KEY);
          if (localGuard) localStorage.setItem(GUARD_LOCAL_KEY, JSON.stringify(updated));
        }
      }

      if (dbId) {
        await supabase
          .from('guards')
          .update({ is_online: true, gate: user.gate || null })
          .eq('guard_id', dbId);
      }

      // Mark offline when this tab/browser is closed
      const markOffline = () => {
        if (dbId) {
          try {
            fetch(`${supabaseUrl}/rest/v1/guards?guard_id=eq.${dbId}`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                'apikey': supabaseAnonKey,
                'Authorization': `Bearer ${supabaseAnonKey}`
              },
              body: JSON.stringify({ is_online: false, gate: null }),
              keepalive: true
            }).catch(() => {}); // ignore fetch errors on unload
          } catch (e) {}
          // Fallback: synchronous XHR (works in some browsers on unload)
          supabase.from('guards').update({ is_online: false, gate: null }).eq('guard_id', dbId);
        }
      };
      window.addEventListener('beforeunload', markOffline);
      return () => window.removeEventListener('beforeunload', markOffline);
    };

    const cleanup = syncOnlineStatus();
    return () => { cleanup.then?.(fn => fn?.()); };
  }, [user?.guardId]);

  // Admin login
  const login = async (id, password, remember) => {
    try {
      const { data, error } = await supabase
        .from('admin_users')
        .select('*')
        .eq('username', id)
        .single();

      if (error || !data || data.password !== password) return false;

      const userData = { name: data.name, role: 'admin' };
      setUser(userData);
      saveSession(userData, remember, 'admin');
      return true;
    } catch (err) {
      console.error('Admin login error:', err);
      return false;
    }
  };

  // Guard login
  const guardLogin = async (guardId, password, remember, gate) => {
    try {
      const { data, error } = await supabase
        .from('guards')
        .select('*')
        .eq('id_no', guardId)
        .single();

      if (error || !data || data.password !== password) return false;

      // Track active guard: mark online, record gate & last_login
      const todayISO = new Date().toISOString().split('T')[0];
      await supabase
        .from('guards')
        .update({ last_login: todayISO, is_online: true, gate: gate || null, login_time: Date.now() })
        .eq('guard_id', data.guard_id);

      let photoSignedUrl = null;
      if (data.photo) {
        const filename = data.photo.split('/').pop();
        const { data: urlData } = await supabase.storage.from('guard-photos').createSignedUrl(filename, 43200); // 12 hours
        photoSignedUrl = urlData?.signedUrl || data.photo;
      }

      const userData = {
        name: data.name,
        guardId: data.id_no,
        dbId: data.guard_id,
        role: 'guard',
        photo: photoSignedUrl,
        gate: gate || null,
        loginTime: Date.now(),
      };
      setUser(userData);
      saveSession(userData, remember, 'guard');
      return true;
    } catch (err) {
      console.error('Guard login error:', err);
      return false;
    }
  };

  const logout = async () => {
    const role = user?.role;
    const dbId = user?.dbId;

    // If guard, mark offline in the database before clearing session
    if (role === 'guard' && dbId) {
      try {
        await supabase
          .from('guards')
          .update({ is_online: false, gate: null })
          .eq('guard_id', dbId);
      } catch (err) {
        console.error('Guard logout update error:', err);
      }
    }

    clearSession();
    setUser(null);

    // Notify other tabs to log out if they share the same role
    const channel = new BroadcastChannel('visitrak_auth');
    channel.postMessage({ type: 'LOGOUT', role: role });
    channel.close();
  };

  // Dynamically restore session (useful when navigating via react-router without a full page load)
  const restoreSession = (role) => {
    if (role === 'guard') {
      const savedGuard = localStorage.getItem(GUARD_LOCAL_KEY);
      if (savedGuard) {
        const parsed = JSON.parse(savedGuard);
        
        let shouldLogout = false;
        if (parsed.loginTime) {
          const lastMidnight = new Date();
          lastMidnight.setHours(0, 0, 0, 0);
          if (Date.now() - parsed.loginTime > 24 * 60 * 60 * 1000 || parsed.loginTime < lastMidnight.getTime()) {
            shouldLogout = true;
          }
        }

        if (shouldLogout) {
          localStorage.removeItem(GUARD_LOCAL_KEY);
          return;
        }
        sessionStorage.setItem(SESSION_KEY, savedGuard);
        setUser(parsed);
      }
    } else if (role === 'admin') {
      const savedAdmin = localStorage.getItem(ADMIN_LOCAL_KEY);
      if (savedAdmin) {
        sessionStorage.setItem(SESSION_KEY, savedAdmin);
        setUser(JSON.parse(savedAdmin));
      }
    }
  };

  // Handle auto-logout for guard after 24 hours or at midnight
  useEffect(() => {
    if (user && user.role === 'guard' && user.loginTime) {
      const now = new Date();
      const timeElapsed = now.getTime() - user.loginTime;
      const twentyFourHours = 24 * 60 * 60 * 1000;
      
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const timeToMidnight = midnight.getTime() - now.getTime();

      const timeRemaining = Math.min(twentyFourHours - timeElapsed, timeToMidnight);

      if (timeRemaining <= 0) {
        logout();
      } else {
        const timer = setTimeout(() => {
          logout();
        }, timeRemaining);
        return () => clearTimeout(timer);
      }
    }
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, login, guardLogin, logout, restoreSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
