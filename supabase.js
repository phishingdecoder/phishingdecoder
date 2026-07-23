const SUPABASE_URL = localStorage.getItem('api_supabase_url') || 'https://eadtchumdwczueyrcawx.supabase.co';
const SUPABASE_ANON_KEY = localStorage.getItem('api_supabase_anon_key') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhZHRjaHVtZHdjenVleXJjYXd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQwMjI2MDcsImV4cCI6MjA5OTU5ODYwN30.6pY_jMP7htBtNT5wHTFnHbBk_QVF6HZw09YLU_1zrqw';

// Helper to get active Worker URL from settings
function getWorkerUrl() {
  return localStorage.getItem('api_worker_url') || 'https://phishingdecoder.cyberrishi.workers.dev';
}

// Custom mock Supabase Auth state listener storage
const authChangeListeners = [];

// Helper: Custom fetch request to worker with credentials
async function workerFetch(path, options = {}) {
  const token = localStorage.getItem('access_token');
  const { signal, ...restOptions } = options;
  const headers = {
    'Content-Type': 'application/json',
    ...(restOptions.headers || {})
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${getWorkerUrl()}${path}`, {
    ...restOptions,
    headers,
    ...(signal ? { signal } : {})
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP error ${res.status}`);
  }
  return data;
}

// Custom mock object matching Supabase Client interface
const supabaseMock = {
  auth: {
    async getSession() {
      const token = localStorage.getItem('access_token');
      if (!token) return { data: { session: null }, error: null };
      
      try {
        // Retrieve profile details to verify JWT token status
        const data = await workerFetch('/api/profile');
        return {
          data: {
            session: {
              access_token: token,
              user: data.user
            }
          },
          error: null
        };
      } catch (err) {
        console.error('Session verify failed:', err);
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        return { data: { session: null }, error: null };
      }
    },

    async getUser() {
      const token = localStorage.getItem('access_token');
      if (!token) return { data: { user: null }, error: null };
      try {
        const data = await workerFetch('/api/profile');
        return { data: { user: data.user }, error: null };
      } catch (err) {
        return { data: { user: null }, error: err };
      }
    },

    onAuthStateChange(callback) {
      authChangeListeners.push(callback);
      // Run initial check
      this.getSession().then(({ data: { session } }) => {
        callback(session ? 'SIGNED_IN' : 'SIGNED_OUT', session);
      });
      return {
        data: {
          subscription: {
            unsubscribe() {
              const idx = authChangeListeners.indexOf(callback);
              if (idx !== -1) authChangeListeners.splice(idx, 1);
            }
          }
        }
      };
    },

    async signInWithOAuth({ provider, options }) {
      const authUrl = `${SUPABASE_URL}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(options.redirectTo)}`;
      window.location.replace(authUrl);
      return { data: {}, error: null };
    },

    async verifyOtp({ email, token, type }) {
      try {
        const data = await workerFetch('/api/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({ email, token, type: type || 'signup' })
        });
        if (data.access_token) {
          localStorage.setItem('access_token', data.access_token);
          localStorage.setItem('refresh_token', data.refresh_token);
        }
        // Notify auth listeners
        authChangeListeners.forEach(cb => cb('SIGNED_IN', { access_token: data.access_token, user: data.user }));
        return { data, error: null };
      } catch (err) {
        return { data: null, error: err };
      }
    },

    async resetPasswordForEmail(email) {
      try {
        const data = await workerFetch('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email })
        });
        return { data, error: null };
      } catch (err) {
        return { data: null, error: err };
      }
    },

    async updateUser({ password }) {
      try {
        const data = await workerFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({ password })
        });
        return { data, error: null };
      } catch (err) {
        return { data: null, error: err };
      }
    },

    async signOut() {
      return await signOutUser();
    },

    async resend({ type, email }) {
      try {
        const data = await workerFetch('/api/auth/resend-otp', {
          method: 'POST',
          body: JSON.stringify({ email })
        });
        return { data, error: null };
      } catch (err) {
        return { data: null, error: err };
      }
    }
  }
};

// Bind to window to allow access as global script
window.supabase = supabaseMock;

// Register a new user
async function signUpUser(email, password, fullName) {
  return await workerFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName })
  });
}
window.signUpUser = signUpUser;

// Log in an existing user
async function signInUser(email, password) {
  const data = await workerFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  if (data.access_token) {
    localStorage.setItem('access_token', data.access_token);
    localStorage.setItem('refresh_token', data.refresh_token);
  }
  // Notify auth listeners
  authChangeListeners.forEach(cb => cb('SIGNED_IN', { access_token: data.access_token, user: data.user }));
  return data;
}
window.signInUser = signInUser;

// Log out current user
async function signOutUser() {
  try {
    await workerFetch('/api/auth/logout', { method: 'POST' });
  } catch (err) {
    console.error('Logout error on worker side:', err);
  } finally {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    authChangeListeners.forEach(cb => cb('SIGNED_OUT', null));
  }
}
window.signOutUser = signOutUser;

// Get current session
async function getCurrentSession() {
  const { data: { session } } = await window.supabase.auth.getSession();
  return session;
}
window.getCurrentSession = getCurrentSession;

// Change user password with current password verification
async function updateUserPassword(newPassword, currentPassword) {
  return await workerFetch('/api/profile', {
    method: 'PUT',
    body: JSON.stringify({ password: newPassword, currentPassword })
  });
}
window.updateUserPassword = updateUserPassword;

// Delete current user account after verifying current password
async function deleteCurrentUserAccount(currentPassword) {
  return await workerFetch('/api/account/delete', {
    method: 'POST',
    body: JSON.stringify({ currentPassword })
  });
}
window.deleteCurrentUserAccount = deleteCurrentUserAccount;

// Update user profile metadata (Full Name & Avatar URL/Base64)
async function updateUserProfile(fullName, avatarUrl) {
  return await workerFetch('/api/profile', {
    method: 'PUT',
    body: JSON.stringify({ fullName, avatarUrl })
  });
}
window.updateUserProfile = updateUserProfile;

/**
 * DATABASE HELPERS (scan_history table)
 */

// Fetch scan history for the logged-in user
async function fetchScanHistory() {
  return await workerFetch('/api/history');
}
window.fetchScanHistory = fetchScanHistory;

// Insert / Run a scan record
async function saveScanRecord(scanData, options = {}) {
  // Extract override key configurations from settings
  const custom_safebrowsing_api_key = localStorage.getItem('api_safebrowsing_key') || '';

  return await workerFetch('/api/scan', {
    method: 'POST',
    body: JSON.stringify({
      url: scanData.url,
      custom_safebrowsing_api_key
    }),
    ...options
  });
}
window.saveScanRecord = saveScanRecord;


// Delete a scan history record
async function deleteScanRecord(id) {
  return await workerFetch(`/api/history/${id}`, {
    method: 'DELETE'
  });
}
window.deleteScanRecord = deleteScanRecord;

// Submit a community phishing report for a URL (one per user per URL)
async function submitPhishingReport(url) {
  return await workerFetch('/api/report', {
    method: 'POST',
    body: JSON.stringify({ url })
  });
}
window.submitPhishingReport = submitPhishingReport;

// Undo / withdraw the current user's phishing report for a URL
async function undoPhishingReport(url) {
  return await workerFetch('/api/report', {
    method: 'DELETE',
    body: JSON.stringify({ url })
  });
}
window.undoPhishingReport = undoPhishingReport;


// Check if current user has already reported a URL + total community count
async function getReportStatus(url) {
  return await workerFetch(`/api/report-status?url=${encodeURIComponent(url)}`);
}
window.getReportStatus = getReportStatus;
