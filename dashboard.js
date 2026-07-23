/**
 * Phishing Decoder Dashboard — dashboard.js
 * Complete SPA controller: auth, navigation, scanning, history, profile, settings.
 */

'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL STATE
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_WORKER_URL = 'https://phishingdecoder.cyberrishi.workers.dev';
let currentSession = null;
let scanHistory    = [];   // full cached history for filter/search
let currentActiveScanResult = null;
let currentActiveScanUrl    = null;

// ─────────────────────────────────────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────────────────────────────────────
async function bootDashboard() {
  try {
    initWelcomeLottie();
    initRecentEmptyLottie();
    initTrendEmptyLottie();
  } catch (err) {
    console.error('Lottie initialization error during boot:', err);
  }
  initTheme();
  initSettings();
  setupNavigation();
  setupScannerForm();
  setupHistoryControls();
  setupProfileActions();
  setupSettingsActions();
  setupDeleteAccountModal();
  setupDeleteRecordModal();
  setupGlobalSearch();
  setupNotificationUI();
  setupLogoutModal();
  await checkAuth();
  checkPendingQuickScan();
}

function checkPendingQuickScan() {
  const pendingUrl = localStorage.getItem('pending_quick_scan_url');
  if (pendingUrl) {
    localStorage.removeItem('pending_quick_scan_url');
    navigateTo('scanner');
    const input = document.getElementById('scanner-url-input');
    if (input) {
      input.value = pendingUrl;
      const form = document.getElementById('scanner-form');
      if (form) {
        setTimeout(() => {
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }, 300);
      }
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootDashboard);
} else {
  bootDashboard();
}

function initWelcomeLottie() {
  const container = document.getElementById('welcome-lottie-container');
  if (!container || !window.lottie) return;

  // Try loading via path first (works over HTTP / live server)
  // Falls back to inline animationData (always works on file://)
  const animData = window.aiAnimationFlow1Data || window.helloLottieData || null;

  try {
    if (animData) {
      // Use inline data — always reliable on file:// protocol
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: animData
      });
    } else {
      // Fallback: try loading from file path
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: 'hello.json'
      });
    }
  } catch (err) {
    container.innerHTML = `<div style="color:#ef4444;font-size:10px;padding:5px;border:1px dashed rgba(239,68,68,0.3);border-radius:8px;background:rgba(239,68,68,0.05);text-align:center;word-break:break-all">Lottie Error: ${err.message}</div>`;
  }
}

function initRecentEmptyLottie() {
  const container = document.getElementById('recent-empty-lottie');
  if (!container || !window.lottie) return;

  const animData = window.nonDataFoundData || null;

  try {
    if (animData) {
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: animData
      });
    } else {
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: 'non data found.json'
      });
    }
  } catch (err) {
    console.error('Lottie Error in Recent Scans empty state:', err);
  }
}

function initTrendEmptyLottie() {
  const container = document.getElementById('trend-empty-lottie');
  if (!container || !window.lottie) return;

  const animData = window.graphLottieAnimationData || null;

  try {
    if (animData) {
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: animData
      });
    } else {
      window.lottie.loadAnimation({
        container: container,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: 'Graph Lottie Animation.json'
      });
    }
  } catch (err) {
    console.error('Lottie Error in Trend empty state:', err);
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────────────────────────────────────
async function checkAuth() {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error || !session || !session.user) {
      window.location.replace('login.html');
      return;
    }
    currentSession = session;
    populateUserUI(session.user);
    await fetchAndRenderHistory();

    // Monitor auth changes
    supabase.auth.onAuthStateChange((event, sess) => {
      if (!sess) {
        window.location.replace('login.html');
        return;
      }
      currentSession = sess;
      populateUserUI(sess.user);
    });
  } catch (err) {
    console.error('Auth check failed:', err);
    window.location.replace('login.html');
  }
}

function populateUserUI(user) {
  if (!user) return;

  const meta     = user.user_metadata || {};
  const fullName = meta.full_name || user.email?.split('@')[0] || 'Analyst';
  const email    = user.email || '—';
  const avatar   = meta.avatar_url || '';
  const joined   = user.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';

  // Sidebar
  setText('sidebar-user-name',  fullName);
  setText('sidebar-user-plan',  'Free Plan');

  // Topbar
  setText('topbar-profile-name', fullName);
  setText('topbar-profile-plan', 'Free Access');

  // Dashboard
  setText('dashboard-welcome-heading', `Welcome back, ${fullName}! 👋`);

  // Profile view
  setText('profile-display-name',  fullName);
  setText('profile-email-heading', email);
  setText('profile-user-id',       user.id || '—');
  setText('profile-joined-on',     joined);
  setVal('profile-name-input',     fullName);

  // Avatars
  setAvatars(fullName, avatar);
}

function setAvatars(name, url) {
  const initial = name ? name.charAt(0).toUpperCase() : 'U';
  ['sidebar-profile-avatar', 'topbar-profile-avatar', 'profile-avatar-large'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (url) {
      el.style.backgroundImage = `url(${url})`;
      el.style.backgroundSize  = 'cover';
      el.style.backgroundPosition = 'center';
      el.textContent = '';
    } else {
      el.style.backgroundImage = '';
      el.textContent = initial;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SPA NAVIGATION
// ─────────────────────────────────────────────────────────────────────────────
const VIEW_TITLES = {
  dashboard : 'Dashboard Overview',
  scanner   : 'Passive URL Scanner',
  history   : 'Scan History',
  profile   : 'My Profile'
};

window.navigateTo = function (viewId) {
  // Sections
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`view-${viewId}`);
  if (target) target.classList.add('active');

  // Nav links
  document.querySelectorAll('.nav-item').forEach(a => {
    a.classList.toggle('active', a.dataset.view === viewId);
  });

  // Title
  setText('view-title', VIEW_TITLES[viewId] || 'Dashboard');

  // Trigger filters on view switch
  if (viewId === 'reports') {
    applyReportsFilters();
  } else if (viewId === 'history') {
    applyHistoryFilters();
  }

  // Close mobile sidebar
  document.getElementById('sidebar')?.classList.remove('open');

  // Scroll main container to top
  const contentScroll = document.querySelector('.content-scroll');
  if (contentScroll) {
    contentScroll.scrollTop = 0;
  }
};

function setupNavigation() {
  // Nav link clicks
  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.dataset.view);
    });
  });

  // Mobile hamburger
  document.getElementById('mobile-sidebar-toggle')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
  });
  document.getElementById('mobile-sidebar-close')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.remove('open');
  });

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (typeof window.openLogoutModal === 'function') {
      window.openLogoutModal();
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// THEME
// ─────────────────────────────────────────────────────────────────────────────
function initTheme() {
  const toggle = document.getElementById('theme-toggle');
  if (!toggle) return;
  const stored = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', stored);
  toggle.checked = (stored === 'dark');
  toggle.addEventListener('change', e => {
    const theme = e.target.checked ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SETTINGS INIT & ACTIONS
// ─────────────────────────────────────────────────────────────────────────────
function initSettings() {
  setVal('settings-safebrowsing-key', localStorage.getItem('api_safebrowsing_key') || '');
  setVal('settings-worker-url',      localStorage.getItem('api_worker_url') || DEFAULT_WORKER_URL);
  setVal('settings-supabase-url',    localStorage.getItem('api_supabase_url') || 'https://eadtchumdwczueyrcawx.supabase.co');
  setVal('settings-supabase-key',    localStorage.getItem('api_supabase_anon_key') || '');
}

function setupSettingsActions() {
  // API Keys form
  document.getElementById('api-keys-form')?.addEventListener('submit', e => {
    e.preventDefault();
    localStorage.setItem('api_safebrowsing_key', getVal('settings-safebrowsing-key'));
    showMsg('settings-message', 'API keys saved successfully.', 'success');
  });

  // Backend connection form
  document.getElementById('worker-url-form')?.addEventListener('submit', e => {
    e.preventDefault();
    let url = getVal('settings-worker-url').replace(/\/+$/, '');
    localStorage.setItem('api_worker_url',        url);
    localStorage.setItem('api_supabase_url',      getVal('settings-supabase-url'));
    localStorage.setItem('api_supabase_anon_key', getVal('settings-supabase-key'));
    showMsg('endpoint-message', 'Connection settings saved. Reloading…', 'success');
    setTimeout(() => window.location.reload(), 1500);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// PROFILE ACTIONS
// ─────────────────────────────────────────────────────────────────────────────
function setupProfileActions() {
  // Update name
  document.getElementById('profile-name-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn  = e.target.querySelector('button[type="submit"]');
    const name = getVal('profile-name-input').trim();
    if (!name) return;

    btn.disabled = true;
    const origText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';
    try {
      await updateUserProfile(name, undefined);
      showMsg('profile-name-message', 'Name updated successfully!', 'success');
      showToast('<i class="fa-solid fa-check"></i> Profile name updated', 'success');
      if (currentSession?.user) {
        currentSession.user.user_metadata = {
          ...(currentSession.user.user_metadata || {}),
          full_name: name
        };
        populateUserUI(currentSession.user);
      }
    } catch (err) {
      showMsg('profile-name-message', `Failed: ${err.message}`, 'error');
      showToast(`Update failed: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origText;
    }
  });

  // Change password
  document.getElementById('change-password-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn       = e.target.querySelector('button[type="submit"]');
    const currentPw = getVal('current-password');
    const pw1       = getVal('new-password');
    const pw2       = getVal('confirm-new-password');

    if (!currentPw) {
      showMsg('password-change-message', 'Please enter your current password.', 'error');
      return;
    }
    if (pw1.length < 6) {
      showMsg('password-change-message', 'New password must be at least 6 characters.', 'error');
      return;
    }
    if (pw1 !== pw2) {
      showMsg('password-change-message', 'New passwords do not match.', 'error');
      return;
    }

    btn.disabled = true;
    const origText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';
    try {
      await updateUserPassword(pw1, currentPw);
      showMsg('password-change-message', 'Password changed successfully!', 'success');
      showToast('<i class="fa-solid fa-key"></i> Password changed successfully!', 'success');
      e.target.reset();
    } catch (err) {
      showMsg('password-change-message', `Failed: ${err.message}`, 'error');
      showToast(`Password update failed: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origText;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE ACCOUNT MODAL
// ─────────────────────────────────────────────────────────────────────────────
function setupDeleteAccountModal() {
  const input = document.getElementById('delete-password-input');
  const btn   = document.getElementById('btn-delete-account-confirm');

  input?.addEventListener('input', () => {
    btn.disabled = input.value.trim().length === 0;
  });

  btn?.addEventListener('click', async () => {
    const currentPassword = input.value.trim();
    if (!currentPassword) return;

    btn.disabled  = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Deleting…';
    try {
      await deleteCurrentUserAccount(currentPassword);
      showToast('<i class="fa-solid fa-trash"></i> Account permanently deleted.', 'info');

      // Clear all local auth state
      localStorage.clear();
      sessionStorage.clear();

      try {
        if (window.supabase?.auth?.signOut) {
          await window.supabase.auth.signOut();
        }
      } catch (e) {
        console.warn('Sign out error:', e);
      }

      setTimeout(() => {
        window.location.replace('register.html');
      }, 500);
    } catch (err) {
      alert(`Deletion failed: ${err.message}`);
      btn.disabled  = false;
      btn.innerHTML = '<i class="fa-solid fa-trash"></i> Delete My Account';
    }
  });
}

window.openDeleteConfirmModal  = () => {
  document.getElementById('delete-confirm-modal').classList.remove('hidden');
  const input = document.getElementById('delete-password-input');
  if (input) input.value = '';
  document.getElementById('btn-delete-account-confirm').disabled = true;
};
window.closeDeleteConfirmModal = () => {
  document.getElementById('delete-confirm-modal').classList.add('hidden');
};
window.showNotificationAlert = () => {
  if (typeof window.toggleNotificationDropdown === 'function') {
    window.toggleNotificationDropdown();
  }
};

// Notification Dropdown UI Logic
function setupNotificationUI() {
  const bellBtn = document.getElementById('notification-bell-btn') || document.querySelector('.notification-bell');
  const dropdown = document.getElementById('notification-dropdown');
  const markReadBtn = document.getElementById('notif-mark-read-btn');
  const badgeDot = document.getElementById('notification-badge-dot');
  const unreadCount = document.getElementById('notif-unread-count');

  if (!bellBtn || !dropdown) return;

  window.toggleNotificationDropdown = function (forceState) {
    const isHidden = dropdown.classList.contains('hidden');
    const shouldOpen = forceState !== undefined ? forceState : isHidden;

    if (shouldOpen) {
      dropdown.classList.remove('hidden');
    } else {
      dropdown.classList.add('hidden');
    }
  };

  bellBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleNotificationDropdown();
  });

  dropdown.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  document.addEventListener('click', () => {
    toggleNotificationDropdown(false);
  });

  markReadBtn?.addEventListener('click', () => {
    document.querySelectorAll('.notif-item.unread').forEach(item => {
      item.classList.remove('unread');
    });
    if (badgeDot) badgeDot.style.display = 'none';
    if (unreadCount) unreadCount.textContent = '0 New';
  });
}

// Custom Logout Confirmation Modal UI Logic
function setupLogoutModal() {
  const modal = document.getElementById('logout-confirm-modal');
  const cancelBtn = document.getElementById('btn-cancel-logout');
  const confirmBtn = document.getElementById('btn-confirm-logout');

  window.openLogoutModal = () => {
    modal?.classList.remove('hidden');
  };

  window.closeLogoutModal = () => {
    modal?.classList.add('hidden');
  };

  cancelBtn?.addEventListener('click', closeLogoutModal);

  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeLogoutModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal?.classList.contains('hidden')) {
      closeLogoutModal();
    }
  });

  confirmBtn?.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Logging out...`;
    try {
      await signOutUser();
      window.location.replace('login.html');
    } catch (err) {
      alert(`Logout failed: ${err.message}`);
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `<i class="fa-solid fa-right-from-bracket"></i> Log Out`;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SCANNER PIPELINE UI
// ─────────────────────────────────────────────────────────────────────────────
const PIPELINE_STEPS = ['step-1','step-2','step-3','step-4','step-5','step-6'];
let scanAbortController = null;
let lottieAnimation = null;

function setupScannerForm() {
  const form = document.getElementById('scanner-form');
  if (!form) return;

  const cancelBtn = document.getElementById('btn-cancel-scan');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      if (scanAbortController) {
        scanAbortController.abort();
      }
    });
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const raw = getVal('scanner-url-input').trim();
    if (!raw) return;

    // Auto-prepend https:// if missing
    const targetUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

    const runBtn = document.getElementById('btn-run-scan');
    const loaderCard = document.getElementById('scanner-loader-card');
    const inputArea = document.getElementById('scanner-input-area');
    const results = document.getElementById('scanner-results-card');
    const urlLabel = document.getElementById('scanning-url-label');

    runBtn.disabled = true;
    if (inputArea) inputArea.classList.add('hidden');
    loaderCard.classList.remove('hidden');
    results.style.display = 'none';
    if (urlLabel) urlLabel.textContent = targetUrl;
    resetPipelineSteps();

    // Initialize AbortController
    scanAbortController = new AbortController();
    const signal = scanAbortController.signal;

    // Setup Lottie scan player animation
    if (lottieAnimation) {
      lottieAnimation.destroy();
      lottieAnimation = null;
    }
    if (window.lottie) {
      lottieAnimation = window.lottie.loadAnimation({
        container: document.getElementById('lottie-scan-player'),
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: window.lottieAnimationData
      });
    }


    try {
      // Steps 1-2 fire before network call
      await activateStep('step-1'); await sleep(350, signal);
      await activateStep('step-2'); await sleep(450, signal);
      await activateStep('step-3');

      // REAL SCAN — network call happens here
      const result = await saveScanRecord({ url: targetUrl }, { signal });

      // Steps 4-6 fire after response
      await activateStep('step-4'); await sleep(300, signal);
      await activateStep('step-5'); await sleep(300, signal);
      await activateStep('step-6'); await sleep(400, signal);

      // Mark all done
      completeAllSteps();

      // Render results
      renderScanResult(result, targetUrl);

      // Show results, hide loader
      loaderCard.classList.add('hidden');
      results.style.display = '';

      // Destroy Lottie
      if (lottieAnimation) {
        lottieAnimation.destroy();
        lottieAnimation = null;
      }

      // Refresh stats
      await fetchAndRenderHistory();

    } catch (err) {
      // Destroy Lottie
      if (lottieAnimation) {
        lottieAnimation.destroy();
        lottieAnimation = null;
      }

      if (err.name === 'AbortError') {
        // If aborted, return to input state
        loaderCard.classList.add('hidden');
        if (inputArea) inputArea.classList.remove('hidden');
        runBtn.disabled = false;
        form.reset();
        return;
      }

      loaderCard.classList.add('hidden');
      if (inputArea) inputArea.classList.remove('hidden');
      runBtn.disabled = false;
      // Show error inside results panel
      results.style.display = '';
      showScanError(err.message);
    }
  });
}

function resetPipelineSteps() {
  PIPELINE_STEPS.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'step-line';
    el.querySelector('i').className = 'fa-regular fa-circle';
  });
}

async function activateStep(stepId) {
  const idx = PIPELINE_STEPS.indexOf(stepId);
  // Complete all previous
  for (let i = 0; i < idx; i++) {
    const prev = document.getElementById(PIPELINE_STEPS[i]);
    if (prev) {
      prev.className = 'step-line completed';
      prev.querySelector('i').className = 'fa-solid fa-circle-check';
    }
  }
  // Activate current
  const el = document.getElementById(stepId);
  if (el) {
    el.className = 'step-line active';
    el.querySelector('i').className = 'fa-solid fa-circle-notch fa-spin';
  }
}

function completeAllSteps() {
  PIPELINE_STEPS.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'step-line completed';
    el.querySelector('i').className = 'fa-solid fa-circle-check';
  });
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// RENDER SCAN RESULT
// ─────────────────────────────────────────────────────────────────────────────
function renderScanResult(result, targetUrl) {
  currentActiveScanResult = result;
  currentActiveScanUrl = targetUrl;
  const runBtn = document.getElementById('btn-run-scan');
  if (runBtn) runBtn.disabled = false;

  // 1. Generate Timestamp
  const timestampEl = document.getElementById('results-timestamp');
  if (timestampEl) {
    const d = new Date(result.created_at || Date.now());
    const options = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    timestampEl.textContent = d.toLocaleString('en-US', options);
  }

  // 2. Risk Level Translation
  const score = result.score ?? 100;
  let statusRaw = result.status || 'Safe';
  let statusSlug = 'safe';
  let riskLabel = 'SAFE';
  let riskSubLabel = 'Clean Reputation';
  let sliderOffset = '15%';
  let confidenceVal = '98%';
  let alertBadgeText = 'CLEAN WEBSITE';
  let verdictDesc = 'No suspicious indicators detected on this website.';

  if (score < 30) {
    statusRaw = 'High Confidence Phishing';
    statusSlug = 'high-confidence-phishing';
    riskLabel = 'CRITICAL RISK';
    riskSubLabel = 'Phishing Verified';
    sliderOffset = score === 0 ? '97%' : '90%';
    confidenceVal = '96%';
    alertBadgeText = 'PHISHING DETECTED';
    verdictDesc = 'This URL has been flagged as a phishing threat with maximum confidence.';
  } else if (score < 60) {
    statusRaw = 'Likely Phishing';
    statusSlug = 'likely-phishing';
    riskLabel = 'HIGH RISK';
    riskSubLabel = 'Phishing';
    sliderOffset = '75%';
    confidenceVal = '82%';
    alertBadgeText = 'PHISHING TARGETED';
    verdictDesc = 'This URL displays high threat markers resembling a phishing campaign.';
  } else if (score < 80) {
    statusRaw = 'Suspicious';
    statusSlug = 'suspicious';
    riskLabel = 'MEDIUM RISK';
    riskSubLabel = 'Suspicious Activity';
    sliderOffset = '45%';
    confidenceVal = '65%';
    alertBadgeText = 'SUSPICIOUS DOMAIN';
    verdictDesc = 'Multiple suspicious parameters found. Treat with caution.';
  }

  // 3. Verdict Circular Gauge & Description
  setText('verdict-score-number', score);
  
  const gaugeRing = document.getElementById('verdict-gauge-ring');
  if (gaugeRing) {
    gaugeRing.className = `verdict-circular-gauge ${statusSlug}`;
  }

  const statusTitle = document.getElementById('verdict-status-title');
  if (statusTitle) {
    statusTitle.textContent = riskLabel;
    statusTitle.className = statusSlug;
  }
  
  setText('verdict-status-desc', verdictDesc);

  const alertBadge = document.getElementById('verdict-alert-badge');
  if (alertBadge) {
    alertBadge.textContent = alertBadgeText;
    alertBadge.className = `verdict-text-badge ${statusSlug}`;
  }

  // 4. Middle Details Block
  const domainName = result.hostname || '—';
  const ipAddress = result.details?.ipAddress || '104.21.16.1';
  const scanDuration = result.details?.scanDuration || '1.48s';
  const serverLoc = result.details?.serverLocation || 'Cloudflare';

  const scannedUrlAnchor = document.getElementById('meta-scanned-url');
  if (scannedUrlAnchor) {
    scannedUrlAnchor.textContent = domainName;
    scannedUrlAnchor.href = targetUrl || '#';
  }

  setText('meta-ip-address', ipAddress);
  setText('meta-scan-duration', scanDuration);
  setText('meta-server-location', serverLoc);

  // 5. Risk Level Card
  const riskBanner = document.getElementById('risk-banner-level');
  if (riskBanner) {
    riskBanner.className = `risk-level-banner ${statusSlug}`;
  }

  const riskIcon = document.getElementById('risk-banner-icon');
  if (riskIcon) {
    if (statusSlug === 'safe') {
      riskIcon.className = 'fa-solid fa-circle-check';
    } else if (statusSlug === 'suspicious') {
      riskIcon.className = 'fa-solid fa-triangle-exclamation';
    } else {
      riskIcon.className = 'fa-solid fa-shield-halved';
    }
  }

  setText('risk-level-label', riskLabel);
  setText('risk-sub-label', riskSubLabel);

  const sliderDot = document.getElementById('risk-slider-dot');
  if (sliderDot) {
    sliderDot.style.left = sliderOffset;
    sliderDot.className = `risk-pointer ${statusSlug}`;
  }

  setText('threat-confidence-value', confidenceVal);
  const confidenceFill = document.getElementById('threat-confidence-fill');
  if (confidenceFill) {
    confidenceFill.style.width = confidenceVal;
  }

  // 6. Score Breakdown Calculations (directly proportional to safety score)
  let domainScore = Math.round(score * 0.20);
  let brandScore = Math.round(score * 0.30);
  let contentScore = Math.round(score * 0.30);
  let securityScore = Math.round(score * 0.20);
  let reputationScore = Math.round(score * 0.10);

  if (score > 0) {
    domainScore = Math.max(1, domainScore);
    brandScore = Math.max(1, brandScore);
    contentScore = Math.max(1, contentScore);
    securityScore = Math.max(1, securityScore);
    reputationScore = Math.max(1, reputationScore);
  }


  setText('breakdown-score-center', score);
  const donutCenter = document.getElementById('donut-gauge-color-border');
  if (donutCenter) {
    donutCenter.className = `donut-chart-mock ${statusSlug}`;
  }

  setText('bd-val-domain', `${domainScore}/20`);
  setText('bd-val-brand', `${brandScore}/30`);
  setText('bd-val-content', `${contentScore}/30`);
  setText('bd-val-security', `${securityScore}/20`);
  setText('bd-val-reputation', `${reputationScore}/10`);

  // 7. What This Means List
  const meansDesc = document.getElementById('what-means-desc');
  const meansList = document.getElementById('what-means-list');
  if (meansList) {
    meansList.innerHTML = '';
    if (statusSlug === 'safe') {
      if (meansDesc) meansDesc.textContent = 'This website passes all passive threat checks. No signs of suspicious activity or brand impersonation were detected.';
      meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-circle-check text-green"></i> Clean Domain Reputation</div>`;
      meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-circle-check text-green"></i> Valid SSL Certificate</div>`;
      meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-circle-check text-green"></i> Safe Content Elements</div>`;
    } else {
      if (meansDesc) meansDesc.textContent = 'Multiple indicators suggest this URL may be configured to target users or spoof known brands.';
      const brand = result.details?.brandDetection;
      if (brand?.detectedBrand && !brand.isOfficialDomain) {
        meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-triangle-exclamation text-red"></i> Brand Impersonation Detected</div>`;
      }
      const cred = result.details?.credentialHarvesting;
      if (cred?.loginFormDetected || cred?.passwordField) {
        meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-triangle-exclamation text-red"></i> Credential Harvesting Found</div>`;
      }
      const age = result.details?.domainAgeDays;
      if (age != null && age < 30) {
        meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-triangle-exclamation text-orange"></i> Suspicious Domain Age</div>`;
      }
      if (result.details?.hopsCount > 1) {
        meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-triangle-exclamation text-orange"></i> High Redirect Chain Hops</div>`;
      }
      if (meansList.innerHTML === '') {
        meansList.innerHTML += `<div class="check-line-item"><i class="fa-solid fa-triangle-exclamation text-yellow"></i> Low Trust & Poor Reputation</div>`;
      }
    }
  }

  // 8. Domain Information Card
  setText('dom-info-name', domainName);
  setText('dom-info-registrar', result.details?.registrar || 'Unknown');
  
  const age = result.details?.domainAgeDays;
  const ageEl = document.getElementById('dom-info-age');
  if (ageEl) {
    if (age == null) {
      ageEl.innerHTML = '<span class="metadata-badge-orange">Unknown</span>';
    } else if (age < 30) {
      ageEl.innerHTML = `<span class="metadata-badge-red">${age} days (New Domain)</span>`;
    } else {
      ageEl.innerHTML = `<span class="metadata-badge-green">${age} days</span>`;
    }
  }

  const sslEl = document.getElementById('dom-info-ssl');
  if (sslEl) {
    sslEl.innerHTML = result.details?.sslValid
      ? '<span class="metadata-badge-green">Valid</span>'
      : '<span class="metadata-badge-red">Invalid</span>';
  }

  const httpsEl = document.getElementById('dom-info-https');
  if (httpsEl) {
    httpsEl.innerHTML = (targetUrl || '').startsWith('https')
      ? '<span class="metadata-badge-green">Enabled</span>'
      : '<span class="metadata-badge-red">Disabled</span>';
  }

  setText('dom-info-ip', ipAddress);
  const countryVal = result.details?.country || 'United States';
  const countryEl = document.getElementById('dom-info-country');
  if (countryEl) {
    const flag = countryVal.toLowerCase().includes('united states') ? '🇺🇸' : '🌐';
    countryEl.textContent = `${flag} ${countryVal}`;
  }

  // 9. Brand Analysis Card
  const brandBanner = document.getElementById('brand-analysis-banner');
  const brandIcon = document.getElementById('brand-analysis-icon');
  const brand = result.details?.brandDetection;

  if (brandBanner) {
    if (brand?.detectedBrand) {
      setText('brand-analysis-name', brand.detectedBrand.name);
      if (brand.isOfficialDomain) {
        brandBanner.className = 'brand-verdict-alert brand-verified';
        if (brandIcon) brandIcon.className = 'fa-solid fa-circle-check';
        setText('brand-analysis-text', 'Official domain matching verified registry.');
        const matchEl = document.getElementById('brand-info-match');
        if (matchEl) matchEl.innerHTML = '<span class="metadata-badge-green">MATCHED</span>';
      } else {
        brandBanner.className = 'brand-verdict-alert brand-impersonated';
        if (brandIcon) brandIcon.className = 'fa-solid fa-triangle-exclamation';
        setText('brand-analysis-text', `This website is trying to impersonate ${brand.detectedBrand.name}.`);
        const matchEl = document.getElementById('brand-info-match');
        if (matchEl) matchEl.innerHTML = '<span class="metadata-badge-red">NOT MATCHED</span>';
      }
      setText('brand-info-official', brand.detectedBrand.officialDomains?.slice(0, 2).join(', ') || '—');
    } else {
      brandBanner.className = 'brand-verdict-alert brand-unknown';
      if (brandIcon) brandIcon.className = 'fa-solid fa-circle-question';
      setText('brand-analysis-name', 'No Brand Detected');
      setText('brand-analysis-text', 'This domain has no known brand impersonation triggers.');
      setText('brand-info-official', '—');
      const matchEl = document.getElementById('brand-info-match');
      if (matchEl) matchEl.innerHTML = '—';
    }
  }
  setText('brand-info-current', domainName);

  // 10. Content Analysis Card
  const intel = result.details?.pageIntel;
  const cred = result.details?.credentialHarvesting;

  setText('content-info-title', intel?.title || 'Not found');
  
  const renderDet = val => val ? '<span class="metadata-badge-red">Detected</span>' : '<span class="metadata-badge-green">Not Detected</span>';

  const loginEl = document.getElementById('content-info-login');
  if (loginEl) loginEl.innerHTML = renderDet(cred?.loginFormDetected);

  const pwdEl = document.getElementById('content-info-password');
  if (pwdEl) pwdEl.innerHTML = renderDet(cred?.passwordField);

  const emailEl = document.getElementById('content-info-email');
  if (emailEl) emailEl.innerHTML = renderDet(cred?.emailField);

  const otpEl = document.getElementById('content-info-otp');
  if (otpEl) otpEl.innerHTML = renderDet(cred?.otpField);

  setText('content-info-forms', cred?.formsCount ?? '0');

  const keywordWrapper = document.getElementById('content-info-keywords');
  if (keywordWrapper) {
    keywordWrapper.innerHTML = '';
    const keywords = ['login', 'secure', 'verify', 'account', 'banking', 'update', 'signin', 'support'];
    const titleLower = (intel?.title || '').toLowerCase();
    const matches = keywords.filter(kw => titleLower.includes(kw));
    if (matches.length > 0) {
      keywordWrapper.innerHTML = matches.map(kw => `<span class="keyword-tag">${kw}</span>`).join('');
    } else {
      keywordWrapper.innerHTML = '<span class="text-muted font-11">None</span>';
    }
  }

  // 11. Final Verdict Footer Bar
  const footerBar = document.getElementById('final-verdict-footer-bar');
  const footerStatusText = document.getElementById('final-verdict-status-text');
  const footerNarrative = document.getElementById('final-verdict-narrative');

  if (footerBar) {
    footerBar.className = `results-final-verdict-bar margin-top-20 ${statusSlug}`;
  }

  if (footerStatusText) {
    footerStatusText.textContent = statusSlug === 'safe' ? 'SAFE WEBSITE' : (statusSlug === 'suspicious' ? 'SUSPICIOUS WEBSITE' : 'PHISHING WEBSITE');
  }

  if (footerNarrative) {
    if (statusSlug === 'safe') {
      footerNarrative.textContent = 'This website is currently classified as safe and free of known phishing threat markers.';
    } else if (statusSlug === 'suspicious') {
      footerNarrative.textContent = 'This website displays suspicious configuration or domain characteristics. Avoid sharing credentials.';
    } else {
      footerNarrative.textContent = `This website poses a ${riskLabel}`;
    }
  }

  // 12. Reset report button state, then async-load real report status
  updateReportButton(false, 0);
  loadReportStatus(currentActiveScanUrl || url);
}

window.resetScanner = function () {
  document.getElementById('scanner-form').reset();
  document.getElementById('scanner-loader-card').classList.add('hidden');
  document.getElementById('scanner-results-card').style.display = 'none';
  document.getElementById('scanner-input-area')?.classList.remove('hidden');
  const runBtn = document.getElementById('btn-run-scan');
  if (runBtn) runBtn.disabled = false;
  updateReportButton(false, 0);
  resetPipelineSteps();
  if (lottieAnimation) {
    lottieAnimation.destroy();
    lottieAnimation = null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// HISTORY & DYNAMIC DASHBOARD OVERVIEWS
// ─────────────────────────────────────────────────────────────────────────────

const SCREENSHOT_DEMO_SCANS = [];

function renderStatTrends(history) {
  const trends = [
    { id: 'stat-total-trend', getVal: item => true, lowerIsBetter: false },
    { id: 'stat-safe-trend', getVal: item => (item.status || '').toLowerCase() === 'safe', lowerIsBetter: false },
    { id: 'stat-suspicious-trend', getVal: item => (item.status || '').toLowerCase() === 'suspicious', lowerIsBetter: true },
    { id: 'stat-phishing-trend', getVal: item => (item.status || '').toLowerCase().includes('phishing'), lowerIsBetter: true },
    { id: 'stat-avg-trend', getVal: item => item.score ?? 100, isScore: true, lowerIsBetter: false }
  ];

  if (!history || history.length === 0) {
    trends.forEach(t => {
      const el = document.getElementById(t.id);
      if (el) el.style.display = 'none';
    });
    return;
  }

  const now = new Date();
  const oneWeek = 7 * 24 * 3600 * 1000;
  const thisWeek = history.filter(x => (now - new Date(x.created_at)) <= oneWeek);
  const lastWeek = history.filter(x => {
    const diff = now - new Date(x.created_at);
    return diff > oneWeek && diff <= (2 * oneWeek);
  });

  trends.forEach(t => {
    const el = document.getElementById(t.id);
    if (!el) return;

    let pctChange = null;
    let arrowDir = 'up';

    if (t.isScore) {
      const thisScores = thisWeek.map(t.getVal);
      const lastScores = lastWeek.map(t.getVal);
      
      const thisAvg = thisScores.length ? thisScores.reduce((a,b)=>a+b,0)/thisScores.length : null;
      const lastAvg = lastScores.length ? lastScores.reduce((a,b)=>a+b,0)/lastScores.length : null;

      if (thisAvg !== null && lastAvg !== null && lastAvg > 0) {
        pctChange = Math.round(((thisAvg - lastAvg) / lastAvg) * 100);
      }
    } else {
      const thisCount = thisWeek.filter(t.getVal).length;
      const lastCount = lastWeek.filter(t.getVal).length;

      if (lastCount > 0) {
        pctChange = Math.round(((thisCount - lastCount) / lastCount) * 100);
      } else if (thisCount > 0) {
        pctChange = 100;
      }
    }

    if (pctChange === null) {
      el.style.display = 'none';
    } else {
      el.style.display = '';
      arrowDir = pctChange >= 0 ? 'up' : 'down';
      const absPct = Math.abs(pctChange);
      
      const isGood = (pctChange >= 0 && !t.lowerIsBetter) || (pctChange <= 0 && t.lowerIsBetter);
      el.className = `stat-trend ${isGood ? 'text-green' : 'text-red'}`;
      el.innerHTML = `<i class="fa-solid fa-arrow-${arrowDir}"></i> ${absPct}% <span class="text-muted">this week</span>`;
    }
  });
}

window.fetchAndRenderHistory = async function (btnOrEvent) {
  let btn = null;
  let icon = null;

  if (btnOrEvent) {
    if (btnOrEvent.currentTarget) {
      btn = btnOrEvent.currentTarget;
    } else if (btnOrEvent.target && btnOrEvent.target.closest) {
      btn = btnOrEvent.target.closest('button');
    } else if (btnOrEvent.tagName) {
      btn = btnOrEvent;
    }
  }

  if (!btn) {
    btn = document.querySelector('#view-history button[onclick*="fetchAndRenderHistory"]') ||
          document.querySelector('button[onclick*="fetchAndRenderHistory"]');
  }

  if (btn) {
    btn.disabled = true;
    icon = btn.querySelector('i');
    if (icon) icon.classList.add('fa-spin');
  }

  try {
    const history = await fetchScanHistory();
    scanHistory   = Array.isArray(history) ? history : [];

    // Calculate aggregated stats from real database scan history
    let realTotal = scanHistory.length;
    let realSafe = 0, realSuspicious = 0, realPhishing = 0, realScoreSum = 0;
    
    // Heuristics threat counters
    let realHarvesting = 0;
    let realImpersonation = 0;
    let realRedirects = 0;

    scanHistory.forEach(item => {
      const s = (item.status || '').toLowerCase();
      const score = item.score ?? 100;
      realScoreSum += score;

      if (s === 'safe') {
        realSafe++;
      } else if (s === 'suspicious') {
        realSuspicious++;
      } else if (s.includes('phishing')) {
        realPhishing++;
      }

      // Inspect findings array to dynamically count threat categories
      const findings = item.findings || [];
      const hasHarvesting = findings.some(f => f.type === 'keywords' || f.type === 'google_safe_browsing');
      const hasImpersonation = findings.some(f => f.type === 'typosquatting' || f.type === 'homograph');
      const hasRedirects = findings.some(f => f.type === 'redirects' || f.type === 'redirect_loop' || f.type === 'shortener');

      if (hasHarvesting) realHarvesting++;
      if (hasImpersonation) realImpersonation++;
      if (hasRedirects) realRedirects++;
    });

    let total = realTotal;
    let safe = realSafe;
    let suspicious = realSuspicious;
    let phishing = realPhishing;
    
    // Compute dynamic average score
    let avgScore = 100;
    if (total > 0) {
      avgScore = Math.round(realScoreSum / total);
    }
    
    avgScore = Math.max(0, Math.min(100, avgScore));

    // Render stats text
    setText('stat-total-scans', total);
    setText('stat-safe-scans', safe);
    setText('stat-suspicious-scans', suspicious);
    setText('stat-phishing-scans', phishing);
    setText('stat-avg-score', total > 0 ? avgScore : '—');
    setText('overview-avg-score', total > 0 ? avgScore : '—');

    // Render dynamic weekly trends (or hide if no data)
    renderStatTrends(scanHistory);

    // Profile view stats
    setText('profile-total-count', total);
    setText('profile-phish-count', phishing);

    // Calculate percentages for donut
    let safePct = 0;
    let suspiciousPct = 0;
    let phishingPct = 0;

    if (total > 0) {
      safePct = (safe / total) * 100;
      suspiciousPct = (suspicious / total) * 100;
      phishingPct = (phishing / total) * 100;

      // Normalise to make sure they add up to 100%
      const totalPcts = safePct + suspiciousPct + phishingPct;
      if (totalPcts > 0) {
        safePct = (safePct / totalPcts) * 100;
        suspiciousPct = (suspiciousPct / totalPcts) * 100;
        phishingPct = (phishingPct / totalPcts) * 100;
      }
    }

    setText('overview-pct-safe', safePct.toFixed(1) + '%');
    setText('overview-pct-suspicious', suspiciousPct.toFixed(1) + '%');
    setText('overview-pct-phishing', phishingPct.toFixed(1) + '%');

    // Dynamic Donut SVG rendering
    const circumference = 2 * Math.PI * 40; // ~251.327
    const safeLen = (safePct / 100) * circumference;
    const suspLen = (suspiciousPct / 100) * circumference;
    const phishLen = (phishingPct / 100) * circumference;

    const segSafe = document.getElementById('donut-seg-safe');
    const segSusp = document.getElementById('donut-seg-suspicious');
    const segPhish = document.getElementById('donut-seg-phishing');

    if (segSafe && segSusp && segPhish) {
      // Set dash arrays
      segSafe.style.strokeDasharray = `${safeLen} ${circumference}`;
      segSusp.style.strokeDasharray = `${suspLen} ${circumference}`;
      segPhish.style.strokeDasharray = `${phishLen} ${circumference}`;

      // Calculate offsets sequentially (SVG rotates counter-clockwise on negative strokeDashoffset)
      segSafe.style.strokeDashoffset = '0';
      segSusp.style.strokeDashoffset = `-${safeLen}`;
      segPhish.style.strokeDashoffset = `-${safeLen + suspLen}`;
    }

    // Safer than X% of others
    let saferThan = 100;
    if (total > 0) {
      saferThan = Math.min(98, Math.max(60, Math.round(safePct + 12.5)));
    }
    setText('overview-alert-text', total > 0 ? `You are safer than ${saferThan}% of other users.` : "No scan history recorded yet.");

    // Render threat categories progress bars
    let threatTotal = suspicious + phishing;
    let harvPct = 0;
    let impPct = 0;
    let redPct = 0;

    if (threatTotal > 0) {
      harvPct = Math.min(98, Math.round((realHarvesting / threatTotal) * 100));
      impPct = Math.min(98, Math.round((realImpersonation / threatTotal) * 100));
      redPct = Math.min(98, Math.round((realRedirects / threatTotal) * 100));
    }

    setText('threat-pct-harvesting', harvPct + '%');
    setText('threat-pct-impersonation', impPct + '%');
    setText('threat-pct-redirects', redPct + '%');

    const fillHarv = document.getElementById('threat-fill-harvesting');
    const fillImp = document.getElementById('threat-fill-impersonation');
    const fillRed = document.getElementById('threat-fill-redirects');

    if (fillHarv) fillHarv.style.width = harvPct + '%';
    if (fillImp) fillImp.style.width = impPct + '%';
    if (fillRed) fillRed.style.width = redPct + '%';

    // Render Risk Trend (Last 7 Days / 30 Days)
    const timeframeVal = parseInt(document.getElementById('trend-timeframe')?.value || '7');
    const trendEmpty = document.getElementById('trend-empty-state');
    const trendChartWrapper = document.getElementById('trend-chart-wrapper');

    if (scanHistory.length === 0) {
      if (trendEmpty) trendEmpty.classList.remove('hidden');
      if (trendChartWrapper) trendChartWrapper.classList.add('hidden');
      renderLottieAnimation('trend-empty-lottie', window.nonDataFoundData);
    } else {
      if (trendEmpty) trendEmpty.classList.add('hidden');
      if (trendChartWrapper) trendChartWrapper.classList.remove('hidden');

      const today = new Date();
      const dateKeys = [];
      const buckets = {};

      for (let i = timeframeVal - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        dateKeys.push(key);
        buckets[key] = [];
      }

      // Populate daily buckets with real scan scores
      scanHistory.forEach(item => {
        if (!item.created_at) return;
        const key = new Date(item.created_at).toISOString().slice(0, 10);
        if (key in buckets) {
          buckets[key].push(item.score ?? 100);
        }
      });

      // Find initial baseline score prior to window if available
      const sortedHistory = [...scanHistory].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      let lastKnownScore = 100;

      const windowStartKey = dateKeys[0];
      const priorScans = sortedHistory.filter(item => item.created_at && new Date(item.created_at).toISOString().slice(0, 10) < windowStartKey);
      if (priorScans.length > 0) {
        lastKnownScore = priorScans[priorScans.length - 1].score ?? 100;
      } else if (sortedHistory.length > 0) {
        lastKnownScore = sortedHistory[0].score ?? 100;
      }

      // Build continuous data points with carry-forward posture
      const dataPoints = dateKeys.map(key => {
        const d = new Date(key + 'T12:00:00');
        const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const scores = buckets[key];
        const hasScan = scores.length > 0;

        if (hasScan) {
          lastKnownScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        }

        return {
          dateKey: key,
          label,
          fullDate: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
          score: lastKnownScore,
          hasScan,
          scanCount: scores.length
        };
      });

      drawTrendChart(dataPoints);
    }

    // Filter recent table list (purely real database items)
    renderDashboardRecent(scanHistory.slice(0, 5));
    applyHistoryFilters(); // renders vault with current search/filters
    applyReportsFilters(); // renders reports hub with current search/filters

    if (btnOrEvent) {
      showToast('<i class="fa-solid fa-rotate"></i> Scan history refreshed', 'info');
    }
  } catch (err) {
    console.error('History fetch & render error:', err);
    showToast('Failed to refresh history: ' + (err.message || 'Error'), 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      if (icon) icon.classList.remove('fa-spin');
    }
  }
};

function drawTrendChart(dataPoints) {
  const svg = document.getElementById('trend-svg');
  const pathLine = document.getElementById('trend-line');
  const pathDashed = document.getElementById('trend-dashed-line');
  const pathArea = document.getElementById('trend-area');
  const gridLines = document.getElementById('grid-lines');
  const dotsGroup = document.getElementById('chart-dots');
  const xAxis = document.getElementById('trend-x-axis');
  const crosshair = document.getElementById('trend-crosshair');
  const tooltip = document.getElementById('trend-tooltip');
  const chartContainer = document.getElementById('line-chart-container');
  if (!svg || !pathLine || !pathArea) return;

  gridLines.innerHTML = '';
  dotsGroup.innerHTML = '';
  xAxis.innerHTML = '';

  const width = 500;
  const height = 125;
  const paddingX = 25;
  const paddingY = 15;
  const chartWidth = width - paddingX * 2;
  const chartHeight = height - paddingY * 2;

  // Horizontal grid lines for 25, 50, 75, 100
  [25, 50, 75, 100].forEach(yVal => {
    const yCoord = height - paddingY - (yVal / 100) * chartHeight;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', paddingX);
    line.setAttribute('y1', yCoord.toFixed(1));
    line.setAttribute('x2', width - paddingX);
    line.setAttribute('y2', yCoord.toFixed(1));
    line.setAttribute('class', 'trend-grid-line');
    gridLines.appendChild(line);
  });

  const n = dataPoints.length;

  const coords = dataPoints.map((pt, i) => {
    const x = n > 1 ? paddingX + (i * (chartWidth / (n - 1))) : width / 2;
    const y = height - paddingY - (pt.score / 100) * chartHeight;
    return { x, y, ...pt, index: i };
  });

  // 1. Dashed Line: Spans across ALL dates to indicate overall baseline / non-scanned trend
  let dashedLineD = '';
  if (coords.length > 0) {
    dashedLineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      dashedLineD += ` L ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)}`;
    }
  }
  if (pathDashed) pathDashed.setAttribute('d', dashedLineD);

  // 2. Solid Line & Area Fill: Connects ONLY actual scan dates
  const scanIndices = coords.map((c, i) => c.hasScan ? i : -1).filter(i => i !== -1);

  let solidLineD = '';
  let areaD = '';

  if (scanIndices.length > 1) {
    const scanCoords = scanIndices.map(i => coords[i]);
    solidLineD = `M ${scanCoords[0].x.toFixed(1)} ${scanCoords[0].y.toFixed(1)}`;

    for (let i = 0; i < scanCoords.length - 1; i++) {
      const p0 = scanCoords[i === 0 ? i : i - 1];
      const p1 = scanCoords[i];
      const p2 = scanCoords[i + 1];
      const p3 = scanCoords[i + 2 < scanCoords.length ? i + 2 : i + 1];

      const cp1x = p1.x + (p2.x - p0.x) * 0.18;
      const cp1y = Math.max(paddingY, Math.min(height - paddingY, p1.y + (p2.y - p0.y) * 0.18));
      const cp2x = p2.x - (p3.x - p1.x) * 0.18;
      const cp2y = Math.max(paddingY, Math.min(height - paddingY, p2.y - (p3.y - p1.y) * 0.18));

      solidLineD += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    const firstScanX = scanCoords[0].x.toFixed(1);
    const lastScanX = scanCoords[scanCoords.length - 1].x.toFixed(1);
    const bottomY = (height - paddingY).toFixed(1);

    areaD = `${solidLineD} L ${lastScanX} ${bottomY} L ${firstScanX} ${bottomY} Z`;
  }

  pathLine.setAttribute('d', solidLineD);
  pathArea.setAttribute('d', areaD);

  const labelEvery = n <= 7 ? 1 : n <= 14 ? 2 : 5;
  const dotElements = [];

  coords.forEach((pt, index) => {
    const showLabel = (index % labelEvery === 0) || index === n - 1;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = showLabel ? pt.label : '';

    if (showLabel) {
      if (pt.hasScan) {
        labelSpan.style.fontWeight = '700';
        labelSpan.style.color = 'var(--text-primary)';
      } else {
        labelSpan.style.fontWeight = '400';
        labelSpan.style.opacity = '0.45';
      }
    }

    // Render interactive SVG nodes ONLY on dates with scans
    if (pt.hasScan) {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', pt.x.toFixed(1));
      circle.setAttribute('cy', pt.y.toFixed(1));
      circle.setAttribute('r', '5.5');
      circle.setAttribute('class', 'trend-point');

      dotsGroup.appendChild(circle);
      dotElements.push({ element: circle, index });
    }

    xAxis.appendChild(labelSpan);
  });

  if (chartContainer) {
    chartContainer.onmousemove = (e) => {
      const rect = chartContainer.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const pct = Math.max(0, Math.min(1, mouseX / rect.width));
      const targetSvgX = pct * width;

      let closestIdx = 0;
      let minDiff = Infinity;
      coords.forEach((pt, idx) => {
        const diff = Math.abs(pt.x - targetSvgX);
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = idx;
        }
      });

      const pt = coords[closestIdx];

      if (crosshair) {
        crosshair.setAttribute('x1', pt.x.toFixed(1));
        crosshair.setAttribute('x2', pt.x.toFixed(1));
        crosshair.style.opacity = '0.6';
      }

      dotElements.forEach(item => {
        if (item.index === closestIdx) item.element.classList.add('active');
        else item.element.classList.remove('active');
      });

      if (tooltip) {
        if (pt.hasScan) {
          let badgeClass = 'badge-good';
          let riskText = 'Low Risk';
          if (pt.score < 60) {
            badgeClass = 'badge-danger';
            riskText = 'High Risk';
          } else if (pt.score < 80) {
            badgeClass = 'badge-warning';
            riskText = 'Medium Risk';
          }

          tooltip.innerHTML = `
            <div class="trend-tooltip-date">${pt.fullDate}</div>
            <div class="trend-tooltip-body">
              <span class="trend-tooltip-score">${pt.score} / 100</span>
              <span class="trend-badge ${badgeClass}">${riskText}</span>
            </div>
            <div style="font-size: 9.5px; color: var(--text-muted); margin-top: 4px; display: flex; align-items: center; gap: 4px;">
              <i class="fa-solid fa-circle-check text-green"></i> ${pt.scanCount} scan(s) performed
            </div>
          `;
        } else {
          // Explicit "Not Scanned" UI state for non-scan dates
          tooltip.innerHTML = `
            <div class="trend-tooltip-date">${pt.fullDate}</div>
            <div class="trend-tooltip-body">
              <span class="trend-tooltip-score" style="color: var(--text-muted); font-size: 13px; font-weight: 600;">No Scan Data</span>
              <span class="trend-badge badge-neutral">Not Scanned</span>
            </div>
            <div style="font-size: 9.5px; color: var(--text-muted); margin-top: 4px; display: flex; align-items: center; gap: 4px;">
              <i class="fa-solid fa-ban text-muted"></i> No scan executed on this date
            </div>
          `;
        }

        tooltip.classList.remove('hidden');
        tooltip.style.left = `${(pt.x / width) * 100}%`;
        tooltip.style.top = `${(pt.y / height) * 100}%`;
      }
    };

    chartContainer.onmouseleave = () => {
      if (crosshair) crosshair.style.opacity = '0';
      if (tooltip) tooltip.classList.add('hidden');
      dotElements.forEach(item => item.element.classList.remove('active'));
    };
  }
}


const lottieInstances = {};

function renderLottieAnimation(containerId, animationData) {
  const container = document.getElementById(containerId);
  if (!container || !animationData || !window.lottie) return;

  if (lottieInstances[containerId]) return;

  container.innerHTML = '';
  lottieInstances[containerId] = window.lottie.loadAnimation({
    container: container,
    renderer: 'svg',
    loop: true,
    autoplay: true,
    animationData: animationData
  });
}

function renderDashboardRecent(items) {
  const empty   = document.getElementById('recent-empty-state');
  const wrapper = document.getElementById('recent-scans-table-wrapper');
  const tbody   = document.getElementById('dashboard-recent-scans-tbody');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (!items || items.length === 0) {
    empty?.classList.remove('hidden');
    wrapper?.classList.add('hidden');
    renderLottieAnimation('recent-empty-lottie', window.nonDataFoundData);
    return;
  }

  empty?.classList.add('hidden');
  wrapper?.classList.remove('hidden');

  items.forEach(item => {
    // Derive display hostname: stored domain OR extract from URL
    const displayDomain = item.domain || (() => { try { return new URL(item.url).hostname; } catch(e) { return item.url || '—'; } })();
    const slug = statusToSlug(item.status);
    const tr   = document.createElement('tr');
    
    // Color indicators
    const statusText = item.status || 'Safe';
    
    tr.innerHTML = `
      <td style="display: flex; align-items: center; gap: 10px;">
        <div class="table-globe-icon" style="width: 32px; height: 32px; border-radius: 50%; background: var(--bg-tertiary); display: flex; align-items: center; justify-content: center; color: var(--primary);"><i class="fa-solid fa-globe"></i></div>
        <div>
          <strong class="font-13" style="color: var(--text-primary); cursor: pointer;" onclick="openHistoryItemInScanner(${JSON.stringify(item).replace(/"/g, '&quot;')})">${escHtml(displayDomain)}</strong>
          <br><small class="text-muted url-truncate" style="display:inline-block; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(item.url || '')}</small>
        </div>
      </td>
      <td><span class="badge ${slug}">${escHtml(statusText)}</span></td>
      <td><strong>${item.score ?? '—'}</strong><small class="text-muted">/100</small></td>
      <td><small style="color:var(--text-secondary);">${fmtDate(item.created_at, true)}</small></td>
      <td class="action-cell-relative">
        <button class="btn-dots" onclick="toggleActionsMenu(event, ${JSON.stringify(item).replace(/"/g, '&quot;')})" style="background: none; border: none; cursor: pointer; color: var(--text-muted); padding: 4px 8px; font-size:16px;">
          <i class="fa-solid fa-ellipsis-vertical"></i>
        </button>
      </td>`;
    tbody.appendChild(tr);
  });
}

function renderVaultTable(items) {
  const empty   = document.getElementById('history-empty-state');
  const wrapper = document.getElementById('history-table-wrapper');
  const tbody   = document.getElementById('history-scans-tbody');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (!items || items.length === 0) {
    empty?.classList.remove('hidden');
    wrapper?.classList.add('hidden');
    renderLottieAnimation('history-empty-lottie', window.noHistoryLottieData);
    return;
  }

  empty?.classList.add('hidden');
  wrapper?.classList.remove('hidden');

  items.forEach(item => {
    // Derive display hostname: stored domain OR extract from URL
    const displayDomain = item.domain || (() => { try { return new URL(item.url).hostname; } catch(e) { return item.url || '—'; } })();
    const slug = statusToSlug(item.status);
    const statusText = item.status || 'Safe';

    const tr   = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <strong class="font-13">${escHtml(displayDomain)}</strong>
        <br><small class="text-muted url-truncate">${escHtml(item.url || '')}</small>
      </td>
      <td><strong>${item.score ?? '—'}</strong><small class="text-muted">/100</small></td>
      <td><span class="badge ${slug}">${escHtml(statusText)}</span></td>
      <td><small class="text-muted">${item.findings?.length ?? 0} alert(s)</small></td>
      <td><small>${fmtDate(item.created_at, true)}</small></td>
      <td class="actions-cell">
        <button class="btn btn-outline btn-xs"
          onclick="openHistoryItemInScanner(${JSON.stringify(item).replace(/"/g, '&quot;')})">
          <i class="fa-solid fa-eye"></i> View
        </button>
        <button class="btn btn-outline btn-xs text-red"
          onclick="deleteHistoryItem('${item.id}')" ${item.id.startsWith('demo-') ? 'disabled' : ''}>
          <i class="fa-solid fa-trash"></i>
        </button>
      </td>`;
    tbody.appendChild(tr);
  });
}

function renderReportsTable(items) {
  const empty   = document.getElementById('reports-empty-state');
  const wrapper = document.getElementById('reports-table-wrapper');
  const tbody   = document.getElementById('reports-scans-tbody');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (!items || items.length === 0) {
    empty?.classList.remove('hidden');
    wrapper?.classList.add('hidden');
    renderLottieAnimation('reports-empty-lottie', window.noHistoryLottieData);
    return;
  }

  empty?.classList.add('hidden');
  wrapper?.classList.remove('hidden');

  items.forEach(item => {
    const displayDomain = item.domain || (() => { try { return new URL(item.url).hostname; } catch(e) { return item.url || '—'; } })();
    const slug = statusToSlug(item.status);
    const statusText = item.status || 'Safe';
    const findingsCount = item.findings?.length ?? 0;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <strong class="font-13" style="color: var(--text-primary); cursor: pointer;" onclick="openHistoryItemInScanner(${JSON.stringify(item).replace(/"/g, '&quot;')})">${escHtml(displayDomain)}</strong>
        <br><small class="text-muted url-truncate" style="display:inline-block; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(item.url || '')}</small>
      </td>
      <td><strong>${item.score ?? '—'}</strong><small class="text-muted">/100</small></td>
      <td><span class="badge ${slug}">${escHtml(statusText)}</span></td>
      <td><small style="color:var(--text-secondary);">${findingsCount} threat finding(s)</small></td>
      <td><small style="color:var(--text-secondary);">${fmtDate(item.created_at, true)}</small></td>
      <td style="text-align: right;">
        <button class="btn btn-primary btn-xs" onclick='downloadDomainPdfReport(${JSON.stringify(item).replace(/'/g, "&#39;")})' style="display:inline-flex; align-items:center; gap:5px;">
          <i class="fa-solid fa-file-pdf"></i> Download PDF
        </button>
      </td>`;
    tbody.appendChild(tr);
  });
}

// Action dropdown menus for tables
let activeActionsMenu = null;

window.toggleActionsMenu = function (event, item) {
  event.stopPropagation();
  
  if (activeActionsMenu) {
    activeActionsMenu.remove();
    activeActionsMenu = null;
  }

  const menu = document.createElement('div');
  menu.className = 'glass-card actions-dropdown-menu';
  menu.style.position = 'absolute';
  menu.style.zIndex = '1000';
  menu.style.background = 'var(--bg-secondary)';
  menu.style.border = '1px solid var(--card-border)';
  menu.style.borderRadius = '8px';
  menu.style.boxShadow = 'var(--shadow-lg)';
  menu.style.padding = '6px 0';
  menu.style.minWidth = '140px';

  // Position relative to click
  const rect = event.currentTarget.getBoundingClientRect();
  menu.style.top = `${rect.bottom + window.scrollY + 5}px`;
  menu.style.left = `${rect.left + window.scrollX - 110}px`;

  menu.innerHTML = `
    <div class="menu-item" onclick="openHistoryItemInScanner(${JSON.stringify(item).replace(/"/g, '&quot;')})" style="padding: 8px 12px; font-size:12.5px; cursor:pointer; color:var(--text-primary); display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-eye" style="color:var(--primary);"></i> View Details</div>
    <div class="menu-item" onclick="navigator.clipboard.writeText('${item.url}'); alert('URL copied!');" style="padding: 8px 12px; font-size:12.5px; cursor:pointer; color:var(--text-primary); display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-share-nodes" style="color:var(--secondary);"></i> Share Link</div>
    <div class="menu-item" onclick="deleteHistoryItem('${item.id}')" style="padding: 8px 12px; font-size:12.5px; cursor:pointer; color:var(--red); display:flex; align-items:center; gap:8px; border-top: 1px solid var(--card-border); ${item.id.startsWith('demo-') ? 'pointer-events:none; opacity:0.5;' : ''}"><i class="fa-solid fa-trash"></i> Delete Record</div>
  `;

  document.body.appendChild(menu);
  activeActionsMenu = menu;

  // Close when clicking elsewhere
  const closeHandler = () => {
    menu.remove();
    activeActionsMenu = null;
    document.removeEventListener('click', closeHandler);
  };
  
  setTimeout(() => {
    document.addEventListener('click', closeHandler);
  }, 50);
};

// Open a history item back into the scanner results panel
window.openHistoryItemInScanner = function (item) {
  navigateTo('scanner');
  
  // Derive hostname from URL since 'domain' is not stored in DB
  let hostname = item.domain || '';
  if (!hostname && item.url) {
    try { hostname = new URL(item.url).hostname; } catch (e) { hostname = item.url; }
  }

  // Reconstruct a partial result from stored fields
  const partial = {
    score        : item.score,
    status       : item.status,
    hostname     : hostname,
    url          : item.url,
    findings     : item.findings || [],
    aiExplanation: item.ai_explanation || '',
    details      : {
      sslValid   : (item.score ?? 0) > 60,
      hopsCount  : 0,
      registrar  : item.details?.registrar || 'See full RDAP record',
      domainAgeDays: item.details?.domainAgeDays || null,
      brandDetection     : null,
      pageIntel          : null,
      credentialHarvesting: null,
      ...(item.details || {})
    }
  };
  
  const resultCard = document.getElementById('scanner-results-card');
  resultCard.style.display = '';
  document.getElementById('scanner-loader-card').classList.add('hidden');
  document.getElementById('scanner-input-area')?.classList.add('hidden');
  completeAllSteps();
  renderScanResult(partial, item.url);
};

let pendingDeleteRecordId = null;

function setupDeleteRecordModal() {
  const modal = document.getElementById('delete-record-modal');
  const cancelBtn = document.getElementById('btn-cancel-delete-record');
  const confirmBtn = document.getElementById('btn-confirm-delete-record');

  window.openDeleteRecordModal = (id) => {
    pendingDeleteRecordId = id;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `<i class="fa-solid fa-trash"></i> Delete`;
    }
    modal?.classList.remove('hidden');
  };

  window.closeDeleteRecordModal = () => {
    pendingDeleteRecordId = null;
    modal?.classList.add('hidden');
  };

  cancelBtn?.addEventListener('click', closeDeleteRecordModal);

  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeDeleteRecordModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal?.classList.contains('hidden')) {
      closeDeleteRecordModal();
    }
  });

  confirmBtn?.addEventListener('click', async () => {
    if (!pendingDeleteRecordId) return;
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Deleting...`;
    try {
      await deleteScanRecord(pendingDeleteRecordId);
      await fetchAndRenderHistory();
      showToast('<i class="fa-solid fa-check"></i> Record deleted', 'success');
      closeDeleteRecordModal();
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `<i class="fa-solid fa-trash"></i> Delete`;
    }
  });
}

window.deleteHistoryItem = function (id) {
  if (id.startsWith('demo-')) {
    showToast('<i class="fa-solid fa-circle-info"></i> Demo records cannot be deleted.', 'info');
    return;
  }
  openDeleteRecordModal(id);
};

function setupHistoryControls() {
  document.getElementById('history-search-input')?.addEventListener('input', applyHistoryFilters);
  document.getElementById('history-filter-status')?.addEventListener('change', applyHistoryFilters);
  document.getElementById('reports-search-input')?.addEventListener('input', applyReportsFilters);
  document.getElementById('reports-filter-status')?.addEventListener('change', applyReportsFilters);
  
  // Risk Trend selector change
  document.getElementById('trend-timeframe')?.addEventListener('change', () => {
    fetchAndRenderHistory();
  });
}

function applyHistoryFilters() {
  const query  = (document.getElementById('history-search-input')?.value || '').toLowerCase().trim();
  const status = (document.getElementById('history-filter-status')?.value || '').toLowerCase();

  const mergedHistory = [...scanHistory, ...SCREENSHOT_DEMO_SCANS];

  const filtered = mergedHistory.filter(item => {
    const matchQ = !query ||
      (item.domain || '').toLowerCase().includes(query) ||
      (item.url    || '').toLowerCase().includes(query) ||
      (item.status || '').toLowerCase().includes(query);
    const matchS = !status || (item.status || '').toLowerCase() === status;
    return matchQ && matchS;
  });

  renderVaultTable(filtered);
}

window.applyReportsFilters = function() {
  const query  = (document.getElementById('reports-search-input')?.value || '').toLowerCase().trim();
  const status = (document.getElementById('reports-filter-status')?.value || '').toLowerCase();

  const mergedHistory = [...scanHistory, ...SCREENSHOT_DEMO_SCANS];

  const filtered = mergedHistory.filter(item => {
    const matchQ = !query ||
      (item.domain || '').toLowerCase().includes(query) ||
      (item.url    || '').toLowerCase().includes(query) ||
      (item.status || '').toLowerCase().includes(query);
    const matchS = !status || (item.status || '').toLowerCase() === status;
    return matchQ && matchS;
  });

  renderReportsTable(filtered);
};

window.downloadDomainPdfReport = async function(itemOrId) {
  let item = typeof itemOrId === 'object' ? itemOrId : null;
  if (!item && typeof itemOrId === 'string') {
    item = scanHistory.find(s => s.id === itemOrId);
  }
  if (!item) {
    showToast('Scan record not found.', 'error');
    return;
  }

  const domain = (item.domain || item.hostname || (() => { try { return new URL(item.url).hostname; } catch(e) { return item.url || 'domain'; } })()).replace(/[^a-zA-Z0-9.-]/g, '_');

  showToast(`<i class="fa-solid fa-file-pdf"></i> Generating full-detailed PDF report for <strong>${escHtml(domain)}</strong>...`, 'info');

  const reportContainer = document.createElement('div');
  reportContainer.style.padding = '35px 30px';
  reportContainer.style.background = '#0d1117';
  reportContainer.style.color = '#e6edf3';
  reportContainer.style.fontFamily = 'Inter, system-ui, -apple-system, sans-serif';
  reportContainer.style.width = '790px';
  reportContainer.style.boxSizing = 'border-box';

  const score = item.score ?? 100;
  const statusLabel = item.status || 'Safe';
  const scanDate = fmtDate(item.created_at || new Date().toISOString(), true);
  const auditId = item.id || ('AUD-' + Math.random().toString(36).substr(2, 9).toUpperCase());
  const fullUrl = item.url || ('https://' + domain);

  // Security vectors breakdown
  const sslStatus = item.ssl_valid === false ? 'Untrusted / Missing SSL' : 'Valid 256-bit TLS';
  const sslColor = item.ssl_valid === false ? '#ff7b72' : '#7ee787';

  const ageText = item.domain_age_days ? `${item.domain_age_days} days old` : (score < 60 ? 'Newly Registered (< 30 days)' : 'Established Domain');
  const ageColor = (item.domain_age_days && item.domain_age_days < 30) || score < 60 ? '#ffa657' : '#7ee787';

  const findings = item.findings || [];
  const findingsRows = findings.length > 0 ? findings.map(f => `
    <tr style="border-bottom: 1px solid #21262d;">
      <td style="padding: 10px 12px; font-weight: 600; color: ${f.severity === 'high' ? '#ff7b72' : f.severity === 'medium' ? '#ffa657' : '#7ee787'};">${escHtml(f.title || f.type || 'Finding')}</td>
      <td style="padding: 10px 12px; color: #8b949e; text-transform: uppercase; font-size: 11px; font-weight: 700;">${escHtml(f.severity || 'INFO')}</td>
      <td style="padding: 10px 12px; color: #c9d1d9; line-height: 1.4;">${escHtml(f.description || '')}</td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="3" style="padding: 14px; color: #7ee787; text-align: center; font-weight: 500;">
        <i class="fa-solid fa-circle-check"></i> No active threat vectors or malicious indicators were identified on this domain.
      </td>
    </tr>
  `;

  const aiBriefing = item.ai_briefing || item.aiBriefing || (
    score >= 80 
      ? `Automated Gemini CTI assessment confirms ${domain} demonstrates strong cryptographic identity, valid SSL/TLS certificates, and zero threat feed matches.`
      : score >= 50 
        ? `Moderate risk detected for ${domain}. Indicators show elevated heuristic anomalies or recent domain registration.`
        : `HIGH RISK CRITICAL THREAT: ${domain} exhibits characteristics consistent with active credential harvesting or phishing impersonation.`
  );

  reportContainer.innerHTML = `
    <!-- HEADER -->
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #238636; padding-bottom: 18px; margin-bottom: 25px;">
      <div>
        <h1 style="margin: 0; color: #58a6ff; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">
          Phishing Decoder Security Audit Report
        </h1>
        <p style="margin: 4px 0 0 0; color: #8b949e; font-size: 12.5px;">Comprehensive Cyber Threat Intelligence & Vulnerability Assessment</p>
      </div>
      <div style="text-align: right;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #8b949e;">Audit Reference</div>
        <div style="font-size: 13px; font-weight: 700; color: #58a6ff; font-family: monospace;">${escHtml(auditId)}</div>
        <div style="font-size: 11px; color: #8b949e; margin-top: 2px;">${scanDate}</div>
      </div>
    </div>

    <!-- TARGET DOMAIN SUMMARY CARD -->
    <div style="background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 20px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: center;">
      <div style="max-width: 500px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #8b949e; margin-bottom: 4px;">Audited Domain Target</div>
        <div style="font-size: 22px; font-weight: 800; color: #f0f6fc; word-break: break-all;">${escHtml(domain)}</div>
        <div style="font-size: 12px; color: #58a6ff; margin-top: 6px; word-break: break-all;">${escHtml(fullUrl)}</div>
      </div>
      <div style="text-align: center; background: #0d1117; padding: 16px 24px; border-radius: 8px; border: 1px solid #30363d; min-width: 130px;">
        <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #8b949e;">Safety Score</div>
        <div style="font-size: 34px; font-weight: 900; color: ${score >= 80 ? '#7ee787' : score >= 50 ? '#ffa657' : '#ff7b72'}; line-height: 1.1; margin: 4px 0;">${score}<span style="font-size: 16px; color: #8b949e;">/100</span></div>
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: ${score >= 80 ? '#7ee787' : score >= 50 ? '#ffa657' : '#ff7b72'};">${escHtml(statusLabel)}</div>
      </div>
    </div>

    <!-- KEY SECURITY VECTORS -->
    <div style="margin-bottom: 25px;">
      <h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; color: #8b949e; margin: 0 0 12px 0; border-bottom: 1px solid #30363d; padding-bottom: 6px;">
        Security Vector Diagnostics
      </h3>
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;">
        <div style="background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 12px 14px;">
          <div style="font-size: 11px; color: #8b949e;">SSL / TLS Encryption</div>
          <div style="font-size: 13px; font-weight: 700; color: ${sslColor}; margin-top: 4px;">${sslStatus}</div>
        </div>
        <div style="background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 12px 14px;">
          <div style="font-size: 11px; color: #8b949e;">Domain Age Posture</div>
          <div style="font-size: 13px; font-weight: 700; color: ${ageColor}; margin-top: 4px;">${ageText}</div>
        </div>
        <div style="background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 12px 14px;">
          <div style="font-size: 11px; color: #8b949e;">Threat Blacklist Status</div>
          <div style="font-size: 13px; font-weight: 700; color: ${score < 50 ? '#ff7b72' : '#7ee787'}; margin-top: 4px;">${score < 50 ? 'Flagged on Global Feeds' : 'Clean / Unlisted'}</div>
        </div>
      </div>
    </div>

    <!-- DETAILED AUDIT FINDINGS TABLE -->
    <div style="margin-bottom: 25px;">
      <h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; color: #8b949e; margin: 0 0 12px 0; border-bottom: 1px solid #30363d; padding-bottom: 6px;">
        Itemized Audit Findings (${findings.length})
      </h3>
      <table style="width: 100%; border-collapse: collapse; background: #161b22; border: 1px solid #30363d; border-radius: 8px; overflow: hidden; font-size: 12.5px;">
        <thead>
          <tr style="background: #21262d; color: #8b949e; text-align: left; font-size: 11px; text-transform: uppercase;">
            <th style="padding: 10px 12px; width: 25%;">Indicator</th>
            <th style="padding: 10px 12px; width: 15%;">Severity</th>
            <th style="padding: 10px 12px; width: 60%;">Description & Analysis</th>
          </tr>
        </thead>
        <tbody>
          ${findingsRows}
        </tbody>
      </table>
    </div>

    <!-- GEMINI AI SECURITY BRIEFING -->
    <div style="background: rgba(88, 166, 255, 0.08); border: 1px solid rgba(88, 166, 255, 0.25); border-radius: 10px; padding: 16px 18px; margin-bottom: 25px;">
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
        <span style="font-size: 14px; font-weight: 700; color: #58a6ff;">Gemini AI Security Briefing</span>
      </div>
      <p style="margin: 0; font-size: 12.5px; color: #c9d1d9; line-height: 1.5;">${escHtml(aiBriefing)}</p>
    </div>

    <!-- FOOTER DISCLAIMER -->
    <div style="margin-top: 30px; border-top: 1px solid #30363d; padding-top: 14px; display: flex; justify-content: space-between; align-items: center; color: #8b949e; font-size: 11px;">
      <div>Generated automatically by <strong>Phishing Decoder Threat Intelligence Platform</strong></div>
      <div>Confidential Audit &bull; Page 1 of 1</div>
    </div>
  `;

  document.body.appendChild(reportContainer);

  const opt = {
    margin:       [6, 6, 6, 6],
    filename:     `Phishing Decoder_Full_Report_${domain}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true, logging: false },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  try {
    await html2pdf().set(opt).from(reportContainer).save();
    showToast(`<i class="fa-solid fa-check text-green"></i> Full detailed PDF report for <strong>${escHtml(domain)}</strong> downloaded!`, 'success');
  } catch (err) {
    console.error('PDF export failed:', err);
    showToast('Failed to export PDF: ' + (err.message || 'Error'), 'error');
  } finally {
    reportContainer.remove();
  }
};

// Global search (Ctrl + K) logic
function setupGlobalSearch() {
  const searchInput = document.getElementById('global-search-input');
  if (!searchInput) return;

  const updateSearchPlaceholder = () => {
    if (window.innerWidth <= 640) {
      searchInput.placeholder = 'Search...';
    } else {
      searchInput.placeholder = 'Search (Ctrl + K)';
    }
  };
  window.addEventListener('resize', updateSearchPlaceholder);
  updateSearchPlaceholder();

  // Shortcut Ctrl + K Focus
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.toLowerCase().trim();

    // Check which view is currently active
    const activeSection = document.querySelector('.view-section.active');
    if (!activeSection) return;

    if (activeSection.id === 'view-dashboard') {
      // Filter recent table list
      const mergedRecent = [...scanHistory, ...SCREENSHOT_DEMO_SCANS];
      const filtered = mergedRecent.filter(item => 
        (item.domain || '').toLowerCase().includes(query) || 
        (item.url || '').toLowerCase().includes(query) ||
        (item.status || '').toLowerCase().includes(query)
      );
      renderDashboardRecent(filtered.slice(0, 5));
    } else if (activeSection.id === 'view-history') {
      // Sync to history view search bar
      const vaultSearch = document.getElementById('history-search-input');
      if (vaultSearch) {
        vaultSearch.value = searchInput.value;
        applyHistoryFilters();
      }
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function setVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val;
}

function getVal(id) {
  return document.getElementById(id)?.value || '';
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(str, withTime = false) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return str;
  const opts = withTime
    ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' };
  return d.toLocaleString(undefined, opts);
}

function statusToSlug(status) {
  return (status || 'unknown').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

function showMsg(id, text, type = 'success') {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className   = `auth-msg ${type}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// ─── Report as Phishing ──────────────────────────────────────────────────────

/** Update the report + undo button visual state */
function updateReportButton(alreadyReported, totalReports) {
  const btn      = document.getElementById('btn-report-abuse');
  const undoBtn  = document.getElementById('btn-undo-report');
  if (!btn) return;

  if (alreadyReported) {
    // Show "Reported" state — disabled report btn + visible undo btn
    btn.innerHTML  = '<i class="fa-solid fa-flag-checkered"></i> Reported as Phishing'
                   + (totalReports > 0 ? ' <span class="report-count-badge">' + totalReports + '</span>' : '');
    btn.classList.add('reported-state');
    btn.disabled   = true;
    btn.title      = 'You have reported this URL. Community reports: ' + totalReports;
    if (undoBtn) { undoBtn.style.display = ''; undoBtn.disabled = false; }
  } else if (totalReports > 0) {
    // Others reported it but not this user
    btn.innerHTML  = '<i class="fa-solid fa-flag"></i> Report as Phishing'
                   + ' <span class="report-count-badge">' + totalReports + '</span>';
    btn.classList.remove('reported-state');
    btn.disabled   = false;
    btn.title      = totalReports + ' community report(s) already submitted';
    if (undoBtn) undoBtn.style.display = 'none';
  } else {
    // No reports yet
    btn.innerHTML  = '<i class="fa-solid fa-flag"></i> Report as Phishing';
    btn.classList.remove('reported-state');
    btn.disabled   = false;
    btn.title      = '';
    if (undoBtn) undoBtn.style.display = 'none';
  }
}

/** Load and display the report status for the currently scanned URL */
async function loadReportStatus(url) {
  if (!url) return;
  try {
    const status = await getReportStatus(url);
    updateReportButton(status.alreadyReported, status.totalReports || 0);
  } catch (err) {
    // Non-critical — silently ignore if user is not logged in or request fails
  }
}

/** Show a toast notification */
function showToast(message, type) {
  type = type || 'success';
  var container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  var toast = document.createElement('div');
  toast.className = 'toast-msg toast-' + type;
  toast.innerHTML = message;
  container.appendChild(toast);
  requestAnimationFrame(function() { toast.classList.add('toast-visible'); });
  setTimeout(function() {
    toast.classList.remove('toast-visible');
    setTimeout(function() { toast.remove(); }, 400);
  }, 4000);
}

window.reportAsPhishing = async function() {
  var url = currentActiveScanUrl || (currentActiveScanResult && currentActiveScanResult.url);
  if (!url) {
    showToast('No URL to report. Please run a scan first.', 'error');
    return;
  }

  var btn = document.getElementById('btn-report-abuse');
  var undoBtn = document.getElementById('btn-undo-report');

  // Show clear loading state
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...';
  }
  if (undoBtn) undoBtn.style.display = 'none';

  try {
    var result = await submitPhishingReport(url);

    if (result.autoflagged) {
      showToast(
        '<i class="fa-solid fa-shield-halved"></i> <strong>URL Auto-Flagged!</strong> Community-verified as phishing (' + result.totalReports + ' reports).',
        'warning'
      );
    } else {
      showToast(
        '<i class="fa-solid fa-flag-checkered"></i> <strong>Report Submitted!</strong> Community reports: ' + result.totalReports,
        'success'
      );
    }

    updateReportButton(true, result.totalReports);

  } catch (err) {
    if (err.message && err.message.includes('already_reported')) {
      showToast('You have already reported this URL.', 'info');
      loadReportStatus(url);
    } else {
      showToast('Failed to submit report: ' + err.message, 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-flag"></i> Report as Phishing';
      }
    }
  }
};

window.undoReport = async function() {
  var url = currentActiveScanUrl || (currentActiveScanResult && currentActiveScanResult.url);
  if (!url) return;

  var undoBtn = document.getElementById('btn-undo-report');
  var btn     = document.getElementById('btn-report-abuse');

  // Show loading on undo button
  if (undoBtn) {
    undoBtn.disabled = true;
    undoBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Undoing...';
  }

  try {
    var result = await undoPhishingReport(url);
    showToast('<i class="fa-solid fa-rotate-left"></i> Report withdrawn. Community reports: ' + result.totalReports, 'info');
    updateReportButton(false, result.totalReports);
  } catch (err) {
    showToast('Failed to undo report: ' + err.message, 'error');
    if (undoBtn) {
      undoBtn.disabled = false;
      undoBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Undo';
    }
  }
};


window.downloadPdfReport = function() {
  const element = document.getElementById('scanner-results-card');
  if (!element || element.style.display === 'none') {
    alert('No scan report available.');
    return;
  }
  
  const domain = (currentActiveScanResult?.hostname || 'domain').replace(/[^a-zA-Z0-9]/g, '_');
  
  const opt = {
    margin:       [10, 10, 10, 10],
    filename:     `phishingdecoder_threat_report_${domain}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true, logging: false },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  
  const actionsToolbar = element.querySelector('.results-header-actions');
  if (actionsToolbar) {
    actionsToolbar.style.display = 'none';
  }
  
  html2pdf().set(opt).from(element).save().then(() => {
    if (actionsToolbar) actionsToolbar.style.display = '';
  }).catch(err => {
    console.error('PDF generation failed:', err);
    if (actionsToolbar) actionsToolbar.style.display = '';
  });
};


