
// ==========================================
// QUICKPESA - AUTHENTICATION SYSTEM
// SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";

const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ==========================================
// HTML ELEMENTS
// ==========================================

const authOverlay = document.getElementById("authOverlay");
const authForm = document.getElementById("authForm");

const authTitle = document.getElementById("authTitle");
const authDescription = document.getElementById("authDescription");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");

const usernameField = document.getElementById("usernameField");
const phoneField = document.getElementById("phoneField");
const referralField = document.getElementById("referralField");

const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const passwordInput = document.getElementById("password");
const referralInput = document.getElementById("referral");

const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const loginButton = document.getElementById("openLogin");
const registerButton = document.getElementById("openRegister");

const switchAuth = document.getElementById("switchAuth");
const switchAuthText = document.getElementById("switchAuthText");

let authMode = "register";

// ==========================================
// MESSAGES
// ==========================================

function showMessage(message, success = false) {
  authMessage.textContent = message;
  authMessage.style.color = success ? "#08b981" : "#ef4444";
}

// ==========================================
// OPEN AND CLOSE AUTHENTICATION
// ==========================================

function openAuth(mode) {
  authOverlay.style.display = "flex";
  setAuthMode(mode);
}

function closeAuth() {
  authOverlay.style.display = "none";
}

document.getElementById("closeAuth").addEventListener("click", closeAuth);

loginButton.addEventListener("click", () => {
  openAuth("login");
});

registerButton.addEventListener("click", () => {
  openAuth("register");
});

// ==========================================
// SWITCH LOGIN / REGISTER
// ==========================================

function setAuthMode(mode) {

  authMode = mode;

  const isRegister = mode === "register";

  authTitle.textContent = isRegister
    ? "Create your account"
    : "Welcome Back";

  authDescription.textContent = isRegister
    ? "Start trading with QuickPesa in minutes"
    : "Sign in to your QuickPesa account";

  authSubmit.textContent = isRegister
    ? "Create Account"
    : "Login";

  usernameField.style.display = isRegister ? "" : "none";
  phoneField.style.display = isRegister ? "" : "none";
  referralField.style.display = isRegister ? "" : "none";

  usernameInput.required = isRegister;

  loginTab.classList.toggle("selected", !isRegister);
  registerTab.classList.toggle("selected", isRegister);

  switchAuthText.firstChild.textContent = isRegister
    ? "Already have an account? "
    : "Don't have an account? ";

  switchAuth.textContent = isRegister ? "Sign in" : "Register";

  passwordInput.autocomplete = isRegister
    ? "new-password"
    : "current-password";

  authForm.reset();

  showMessage("");
}

loginTab.addEventListener("click", () => {
  setAuthMode("login");
});

registerTab.addEventListener("click", () => {
  setAuthMode("register");
});

switchAuth.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "register" : "login");
});

// ==========================================
// PASSWORD VISIBILITY
// ==========================================

document.getElementById("togglePassword").addEventListener("click", function () {

  const isHidden = passwordInput.type === "password";

  passwordInput.type = isHidden ? "text" : "password";

  this.textContent = isHidden ? "Hide" : "Show";

});

// ==========================================
// DASHBOARD
// ==========================================

function openDashboard(session) {

  if (!session) return;

  const user = session.user;

  const username =
    user.user_metadata?.username ||
    user.email?.split("@")[0] ||
    "User";

  document.getElementById("accountSubtitle").textContent =
    "Welcome, " + username;

  closeAuth();

}

// ==========================================
// REGISTRATION AND LOGIN
// ==========================================

authForm.addEventListener("submit", async function (event) {

  event.preventDefault();

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;

  const username = usernameInput.value.trim();
  const phone = phoneInput.value.trim();
  const referral = referralInput.value.trim();

  if (!email || !password) {
    showMessage("Enter your email and password.");
    return;
  }

  if (authMode === "register" && !username) {
    showMessage("Enter your username.");
    return;
  }

  if (authMode === "register" && password.length < 6) {
    showMessage("Password must be at least 6 characters.");
    return;
  }

  authSubmit.disabled = true;
  authSubmit.textContent = "PLEASE WAIT...";

  showMessage("");

  try {

    // ======================================
    // CREATE ACCOUNT
    // ======================================

    if (authMode === "register") {

      const { data, error } = await db.auth.signUp({

        email: email,

        password: password,

        options: {

          data: {
            username: username,
            phone: phone,
            referral: referral
          }

        }

      });

      if (error) throw error;

      if (!data.session) {
        throw new Error(
          "Account created, but automatic login failed. Disable email confirmation in Supabase."
        );
      }

      showMessage("Account created successfully!", true);

      openDashboard(data.session);

    }

    // ======================================
    // LOGIN EXISTING ACCOUNT
    // ======================================

    else {

      const { data, error } = await db.auth.signInWithPassword({

        email: email,

        password: password

      });

      if (error) throw error;

      showMessage("Login successful!", true);

      openDashboard(data.session);

    }

  } catch (error) {

    showMessage(error.message || "Authentication failed.");

  } finally {

    authSubmit.disabled = false;

    authSubmit.textContent =
      authMode === "register" ? "Create Account" : "Login";

  }

});

// ==========================================
// CHECK EXISTING LOGIN SESSION
// ==========================================

async function checkSession() {

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error("Session error:", error.message);
    return;
  }

  if (data.session) {

    openDashboard(data.session);

  }

}

// ==========================================
// AUTHENTICATION STATE
// ==========================================

db.auth.onAuthStateChange((event, session) => {

  if (event === "SIGNED_OUT") {

    openAuth("login");

  }

});

// ==========================================
// LOGOUT
// ==========================================

async function logout() {

  const { error } = await db.auth.signOut();

  if (error) {

    console.error("Logout failed:", error.message);

    return;

  }

  openAuth("login");

}

// ==========================================
// START QUICKPESA
// ==========================================

checkSession();
    
