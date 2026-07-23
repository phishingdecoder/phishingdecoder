
document.addEventListener('DOMContentLoaded', async () => {
  // If already logged in, redirect
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user) {
    window.location.replace('dashboard.html');
    return;
  }

  setupRegisterListeners();
});

function setupRegisterListeners() {
  const form = document.getElementById('register-form');
  const msg = document.getElementById('auth-message');
  const btnGoogle = document.getElementById('btn-google');
  const btnGithub = document.getElementById('btn-github');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const password = document.getElementById('register-password').value;
    const confirmPassword = document.getElementById('register-confirm-password').value;
    const submitBtn = form.querySelector('button[type="submit"]');

    // Validation checks
    if (password.length < 6) {
      msg.textContent = 'Password must be at least 6 characters long.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    if (password !== confirmPassword) {
      msg.textContent = 'Passwords do not match. Please ensure both passwords are identical.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    const termsCheckbox = document.getElementById('register-terms');
    if (termsCheckbox && !termsCheckbox.checked) {
      msg.textContent = 'Please read and agree to the Terms & Conditions and Privacy Policy to proceed.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `Creating Account <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      // Call signUpUser in supabase.js which updates raw_user_meta_data and dispatches OTP
      await signUpUser(email, password, fullName);

      msg.textContent = 'Account initiated successfully! Redirecting to email verification...';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      // Redirect to verification screen with email parameter
      setTimeout(() => {
        window.location.replace(`verify.html?email=${encodeURIComponent(email)}`);
      }, 800);
    } catch (err) {
      msg.textContent = `Registration Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Create Account</span> <i class="fa-solid fa-user-plus"></i>`;
    }
  });

  // Social log in / sign up (Google & GitHub)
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
      msg.textContent = `Social OAuth Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    }
  };

  btnGoogle.addEventListener('click', () => handleOAuth('google'));
  btnGithub.addEventListener('click', () => handleOAuth('github'));
}
