let countdownTimer;
let timeLeft = 60;
let userEmail = '';

document.addEventListener('DOMContentLoaded', async () => {
  // Always clear any existing auth tokens so refreshing or navigating back will NOT auto login!
  try {
    if (window.supabase && window.supabase.auth && typeof window.supabase.auth.signOut === 'function') {
      await window.supabase.auth.signOut();
    }
  } catch (e) {
    // Ignore error
  }
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('sb-access-token');

  setupForgotPasswordFlow();
  setupOtpInputShifts();
});

function setupOtpInputShifts() {
  const fields = document.querySelectorAll('.otp-digit-field');
  fields.forEach((field, index) => {
    field.addEventListener('input', (e) => {
      const val = e.target.value;
      if (!/^\d*$/.test(val)) {
        e.target.value = '';
        return;
      }
      if (val && index < fields.length - 1) {
        fields[index + 1].focus();
      }
    });

    field.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!field.value && index > 0) {
          fields[index - 1].value = '';
          fields[index - 1].focus();
        } else {
          field.value = '';
        }
        e.preventDefault();
      }
    });

    field.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text').trim();
      if (/^\d{6}$/.test(text)) {
        for (let i = 0; i < 6; i++) {
          fields[i].value = text[i];
        }
        fields[5].focus();
      }
    });
  });
}

function setupOtpTimer() {
  const timerText = document.getElementById('otp-timer-text');
  const secondsSpan = document.getElementById('timer-seconds');
  const btnResend = document.getElementById('btn-resend-otp');

  timeLeft = 60;
  if (btnResend) btnResend.disabled = true;
  if (timerText) timerText.style.display = 'inline';
  if (secondsSpan) secondsSpan.textContent = timeLeft;

  if (countdownTimer) clearInterval(countdownTimer);

  countdownTimer = setInterval(() => {
    timeLeft--;
    if (secondsSpan) secondsSpan.textContent = timeLeft;

    if (timeLeft <= 0) {
      clearInterval(countdownTimer);
      if (btnResend) btnResend.disabled = false;
      if (timerText) timerText.style.display = 'none';
    }
  }, 1000);
}

function setupForgotPasswordFlow() {
  const emailForm = document.getElementById('step-email-form');
  const otpForm = document.getElementById('step-otp-form');
  const passwordForm = document.getElementById('step-password-form');
  const msg = document.getElementById('auth-message');
  const btnResend = document.getElementById('btn-resend-otp');

  // STEP 1: Send 6-Digit OTP to Email
  emailForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    userEmail = document.getElementById('recovery-email').value.trim();
    const btn = document.getElementById('btn-send-otp');

    try {
      btn.disabled = true;
      btn.innerHTML = `Sending Code <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      const { error } = await window.supabase.auth.resetPasswordForEmail(userEmail);
      if (error) throw error;

      document.getElementById('sent-email-display').textContent = userEmail;
      emailForm.classList.add('hidden');
      otpForm.classList.remove('hidden');
      document.getElementById('flow-subtitle').textContent = 'Enter 6-Digit Code';
      
      msg.textContent = 'A 6-digit verification code has been sent to your email.';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      setupOtpTimer();
      const firstOtp = document.getElementById('otp-1');
      if (firstOtp) firstOtp.focus();
    } catch (err) {
      msg.textContent = `Error: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<span>Send 6-Digit OTP</span> <i class="fa-regular fa-paper-plane"></i>`;
    }
  });

  // Resend OTP
  if (btnResend) {
    btnResend.addEventListener('click', async () => {
      if (!userEmail) return;
      try {
        msg.classList.add('hidden');
        const { error } = await window.supabase.auth.resetPasswordForEmail(userEmail);
        if (error) throw error;

        msg.textContent = 'Verification code resent successfully!';
        msg.className = 'auth-msg success';
        msg.classList.remove('hidden');
        setupOtpTimer();
      } catch (err) {
        msg.textContent = `Could not resend code: ${err.message}`;
        msg.className = 'auth-msg error';
        msg.classList.remove('hidden');
      }
    });
  }

  // STEP 2: Verify 6-Digit OTP
  otpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-verify-otp');
    const d1 = document.getElementById('otp-1').value;
    const d2 = document.getElementById('otp-2').value;
    const d3 = document.getElementById('otp-3').value;
    const d4 = document.getElementById('otp-4').value;
    const d5 = document.getElementById('otp-5').value;
    const d6 = document.getElementById('otp-6').value;
    const otpCode = `${d1}${d2}${d3}${d4}${d5}${d6}`;

    if (otpCode.length < 6) {
      msg.textContent = 'Please fill out all 6 digits.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    try {
      btn.disabled = true;
      btn.innerHTML = `Verifying <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      const { data, error } = await window.supabase.auth.verifyOtp({
        email: userEmail,
        token: otpCode,
        type: 'recovery'
      });

      if (error) throw error;

      if (countdownTimer) clearInterval(countdownTimer);

      otpForm.classList.add('hidden');
      passwordForm.classList.remove('hidden');
      document.getElementById('flow-subtitle').textContent = 'Set New Password';

      msg.textContent = 'Code verified! Enter your new password below.';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      const passInput = document.getElementById('new-password');
      if (passInput) passInput.focus();
    } catch (err) {
      msg.textContent = `Verification Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<span>Verify OTP Code</span> <i class="fa-regular fa-circle-check"></i>`;
    }
  });

  // STEP 3: Apply New Password & Force Logout (NO AUTO LOGIN)
  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-apply-password');
    const newPass = document.getElementById('new-password').value;
    const confirmPass = document.getElementById('confirm-new-password').value;

    if (newPass.length < 6) {
      msg.textContent = 'Password must be at least 6 characters long.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    if (newPass !== confirmPass) {
      msg.textContent = 'New password and confirm password do not match.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    try {
      btn.disabled = true;
      btn.innerHTML = `Applying Password <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      const { error } = await window.supabase.auth.updateUser({
        password: newPass
      });

      if (error) throw error;

      // EXPLICIT REQUIREMENT: Immediately destroy session so user MUST sign in manually!
      try {
        await window.supabase.auth.signOut();
      } catch (e) {}
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('sb-access-token');

      msg.textContent = 'Password successfully updated! Redirecting to login page...';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      setTimeout(() => {
        window.location.replace('login.html?reset_success=true');
      }, 2000);
    } catch (err) {
      msg.textContent = `Password Update Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      btn.disabled = false;
      btn.innerHTML = `<span>Apply New Password</span> <i class="fa-solid fa-check-double"></i>`;
    }
  });
}
