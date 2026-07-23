
let countdownTimer;
let timeLeft = 60;

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const email = params.get('email') || '';
  
  if (email) {
    document.getElementById('verify-email-text').textContent = email;
  }

  setupOtpInputShifts();
  setupOtpTimer(email);
  setupOtpActions(email);
});

function setupOtpInputShifts() {
  const fields = document.querySelectorAll('.otp-digit-field');
  
  fields.forEach((field, index) => {
    // Focus next box on keyup/input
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

    // Handle backspace shift focus on keydown
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!field.value && index > 0) {
          fields[index - 1].value = ''; // Clear previous box
          fields[index - 1].focus();
        } else {
          field.value = ''; // Clear current box
        }
        e.preventDefault();
      }
    });

    // Handle paste events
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

  // Focus first digit
  if (fields[0]) fields[0].focus();
}

function setupOtpTimer(email) {
  const timerText = document.getElementById('otp-timer-text');
  const secondsSpan = document.getElementById('timer-seconds');
  const btnResend = document.getElementById('btn-resend');

  timeLeft = 60;
  btnResend.disabled = true;
  timerText.style.display = 'inline';
  secondsSpan.textContent = timeLeft;

  if (countdownTimer) clearInterval(countdownTimer);

  countdownTimer = setInterval(() => {
    timeLeft--;
    secondsSpan.textContent = timeLeft;

    if (timeLeft <= 0) {
      clearInterval(countdownTimer);
      btnResend.disabled = false;
      timerText.style.display = 'none';
    }
  }, 1000);
}

function setupOtpActions(email) {
  const form = document.getElementById('otp-form');
  const msg = document.getElementById('auth-message');
  const btnResend = document.getElementById('btn-resend');
  const successOverlay = document.getElementById('success-overlay');

  // Submit OTP
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');

    // Assemble code
    const d1 = document.getElementById('otp-1').value;
    const d2 = document.getElementById('otp-2').value;
    const d3 = document.getElementById('otp-3').value;
    const d4 = document.getElementById('otp-4').value;
    const d5 = document.getElementById('otp-5').value;
    const d6 = document.getElementById('otp-6').value;
    
    const otpCode = `${d1}${d2}${d3}${d4}${d5}${d6}`;

    if (otpCode.length < 6) {
      msg.textContent = 'Please fill out all 6 digit verification boxes.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }

    try {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `Verifying Code <i class="fa-solid fa-spinner spinning"></i>`;
      msg.classList.add('hidden');

      // Verify OTP in Supabase
      const { data, error } = await supabase.auth.verifyOtp({
        email: email,
        token: otpCode,
        type: 'signup'
      });

      if (error) throw error;

      // Clear timer interval
      if (countdownTimer) clearInterval(countdownTimer);

      // Trigger success animation with Account Created.json
      if (successOverlay) {
        successOverlay.classList.remove('hidden');
        const lottieContainer = document.getElementById('account-created-lottie-container');
        if (window.lottie && lottieContainer) {
          lottieContainer.innerHTML = '';
          window.lottie.loadAnimation({
            container: lottieContainer,
            renderer: 'svg',
            loop: false,
            autoplay: true,
            path: 'Account Created.json'
          });
        }
      }

      setTimeout(() => {
        window.location.replace('dashboard.html');
      }, 2600); // Allow full animation to play completely
    } catch (err) {
      msg.textContent = `Verification Failed: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Verify & Continue</span> <i class="fa-regular fa-circle-check"></i>`;
    }
  });

  // Resend code
  btnResend.addEventListener('click', async () => {
    if (!email) {
      msg.textContent = 'Error: Email address is missing. Please sign up again.';
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
      return;
    }
    try {
      msg.classList.add('hidden');
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email
      });
      if (error) throw error;
      
      msg.textContent = 'Verification code resent successfully!';
      msg.className = 'auth-msg success';
      msg.classList.remove('hidden');

      // Restart timer
      setupOtpTimer(email);
    } catch (err) {
      msg.textContent = `Could not resend: ${err.message}`;
      msg.className = 'auth-msg error';
      msg.classList.remove('hidden');
    }
  });

}
