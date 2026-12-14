
// ======================================
// QUICKPESA - SUPABASE AUTHENTICATION
// ======================================

const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";

const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ======================================
// ELEMENTS
// ======================================

const authOverlay = document.getElementById("authOverlay");
const authForm = document.getElementById("authForm");

const authTitle = document.getElementById("authTitle");
const authDescription = document.getElementById("authDescription");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");

const usernameField = document.getElementById("usernameField");
const phoneField = document.getElementById("phoneField");
const referralField = document.getElementById("referralField");

const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const passwordInput = document.getElementById("password");
const referralInput = document.getElementById("referral");

// ======================================
// AUTH MODE
// ======================================

let authMode = "login";

function showMessage(message, success = false) {
  if (!authMessage) return;

  authMessage.textContent = message;
  authMessage.style.color = success ? "#08b981" : "#ef4444";
}

function openAuth(mode = "login") {
  if (!authOverlay) return;

  authOverlay.style.display = "flex";
  setAuthMode(mode);
}

function closeAuth() {
  authOverlay.style.display = "none";
}

function setAuthMode(mode) {
  authMode = mode;

  const isRegister = mode === "register";

  if (authTitle) {
    authTitle.textContent = isRegister ? "Create Account" : "Welcome Back";
  }

  if (authDescription) {
    authDescription.textContent = isRegister
      ? "Register your QuickPesa account"
      : "Login to your QuickPesa account";
  }

  if (authSubmit) {
    authSubmit.textContent = isRegister ? "REGISTER" : "LOGIN";
  }

  if (usernameField) {
    usernameField.style.display = isRegister ? "" : "none";
  }

  if (phoneField) {
    phoneField.style.display = isRegister ? "" : "none";
  }

  if (referralField) {
    referralField.style.display = isRegister ? "" : "none";
  }

  if (loginTab) {
    loginTab.classList.toggle("active", !isRegister);
  }

  if (registerTab) {
    registerTab.classList.toggle("active", isRegister);
  }

  if (authForm) authForm.reset();

  showMessage("");
}

// ======================================
// LOGIN TAB
// ======================================

loginTab?.addEventListener("click", () => {
  setAuthMode("login");
});

// ======================================
// REGISTER TAB
// ======================================

registerTab?.addEventListener("click", () => {
  setAuthMode("register");
});

// ======================================
// OPEN LOGIN / REGISTER
// ======================================

document.getElementById("openLogin")?.addEventListener("click", () => {
  openAuth("login");
});

document.getElementById("openRegister")?.addEventListener("click", () => {
  openAuth("register");
});

document.getElementById("closeAuth")?.addEventListener("click", closeAuth);

// ======================================
// PASSWORD VISIBILITY
// ======================================

document.getElementById("togglePassword")?.addEventListener("click", () => {
  if (!passwordInput) return;

  passwordInput.type =
    passwordInput.type === "password" ? "text" : "password";
});

// ======================================
// REGISTRATION AND LOGIN
// ======================================

authForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput?.value.trim().toLowerCase();
  const password = passwordInput?.value;
  const username = usernameInput?.value.trim();
  const phone = phoneInput?.value.trim();
  const referral = referralInput?.value.trim();

  if (!email || !password) {
    showMessage("Enter your email and password.");
    return;
  }

  if (authMode === "register" && !username) {
    showMessage("Enter your username.");
    return;
  }

  if (authMode === "register" && password.length < 6) {
    showMessage("Password must have at least 6 characters.");
    return;
  }

  if (authSubmit) {
    authSubmit.disabled = true;
    authSubmit.textContent = "PLEASE WAIT...";
  }

  showMessage("");

  try {

    // ==================================
    // REGISTER
    // ==================================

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
          "Registration created, but automatic login is unavailable. Check that email confirmation is disabled in Supabase."
        );
      }

      showMessage("Account created successfully!", true);

      await loadDashboard(data.session);

      return;
    }

    // ==================================
    // LOGIN
    // ==================================

    const { data, error } = await db.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) throw error;

    showMessage("Login successful!", true);

    await loadDashboard(data.session);

  } catch (error) {

    showMessage(error.message || "Something went wrong.");

  } finally {

    if (authSubmit) {
      authSubmit.disabled = false;
      authSubmit.textContent =
        authMode === "register" ? "REGISTER" : "LOGIN";
    }
  }
});

// ======================================
// LOAD DASHBOARD
// ======================================

async function loadDashboard(session) {

  if (!session) return;

  closeAuth();

  const user = session.user;

  const displayName =
    user.user_metadata?.username ||
    user.email?.split("@")[0] ||
    "User";

  const accountSubtitle = document.getElementById("accountSubtitle");

  if (accountSubtitle) {
    accountSubtitle.textContent = displayName;
  }

  // Load wallet information

  await loadWallet(session.access_token);
}

// ======================================
// LOAD WALLET
// ======================================

async function loadWallet(accessToken) {

  try {

    const response = await fetch("/api/wallet", {
      method: "GET",

      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error("Wallet could not be loaded.");
    }

    const wallet = await response.json();

    const balanceElement = document.getElementById("balance");

    if (balanceElement && wallet.balance !== undefined) {
      balanceElement.textContent =
        Number(wallet.balance).toFixed(2);
    }

  } catch (error) {

    console.error("Wallet error:", error.message);

  }
}

// ======================================
// CHECK EXISTING SESSION
// ======================================

async function checkSession() {

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error.message);
    return;
  }

  if (data.session) {
    await loadDashboard(data.session);
  }
}

// ======================================
// AUTH STATE CHANGES
// ======================================

db.auth.onAuthStateChange((event, session) => {

  if (event === "SIGNED_OUT") {
    openAuth("login");
  }

});

// ======================================
// LOGOUT
// ======================================

async function logout() {

  const { error } = await db.auth.signOut();

  if (error) {
    console.error("Logout error:", error.message);
    return;
  }

  openAuth("login");
}

// Support existing logout controls if present

document.getElementById("logout")?.addEventListener("click", logout);

document.getElementById("signOut")?.addEventListener("click", logout);

// ======================================
// START QUICKPESA
// ======================================

checkSession();
