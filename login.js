
document.addEventListener('DOMContentLoaded', async () => {
  // Check session on load
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user) {
    window.location.replace('dashboard.html');
    return;
  }

  setupAuthListeners();
});

function setupAuthListeners() {
  const form = document.getElementById('login-form');
  const msg = document.getElementById('auth-message');
  const btnGoogle = document.getElementById('btn-google');
  const btnGithub = document.getElementById('btn-github');

  // Email login
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const submitBtn = form.querySelector('button[type="submit"]');

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `Logging In <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      await signInUser(email, password);
      
      msg.textContent = 'Login successful! Redirecting to Dashboard...';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      setTimeout(() => {
        window.location.replace('dashboard.html');
      }, 800);
    } catch (err) {
      msg.textContent = `Login Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Sign In</span> <i class="fa-solid fa-right-to-bracket"></i>`;
    }
  });

  // Social logins (Google & GitHub)
  const handleOAuth = async (provider) => {
    try {
      msg.classList.add('hidden');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider,
        options: {
          redirectTo: window.location.origin + '/dashboard.html'
        }
      });
      if (error) throw error;
    } catch (err) {
      msg.textContent = `Social Login Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    }
  };

  btnGoogle.addEventListener('click', () => handleOAuth('google'));
  btnGithub.addEventListener('click', () => handleOAuth('github'));
}
