
const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";
const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

const supabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let currentUser = null;
let currentAccount = "demo";

// ELEMENTS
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

const balance = document.getElementById("balance");
const balanceLabel = document.getElementById("balanceLabel");
const accountSubtitle = document.getElementById("accountSubtitle");

let authMode = "register";

// AUTH SCREEN
function showAuth(mode) {
  authMode = mode;
  authOverlay.classList.remove("hidden");
  authMessage.textContent = "";

  const registering = mode === "register";

  usernameField.classList.toggle("hidden", !registering);
  phoneField.classList.toggle("hidden", !registering);
  referralField.classList.toggle("hidden", !registering);

  usernameInput.required = registering;

  authTitle.textContent = registering
    ? "Create your account"
    : "Welcome back";

  authDescription.textContent = registering
    ? "Start trading with QuickPesa"
    : "Sign in to your QuickPesa account";

  authSubmit.textContent = registering
    ? "Create Account"
    : "Sign In";

  registerTab.classList.toggle("selected", registering);
  loginTab.classList.toggle("selected", !registering);

  document.getElementById("switchAuthText").innerHTML =
    registering
      ? 'Already have an account? <button type="button" id="switchAuth">Sign in</button>'
      : 'Don\'t have an account? <button type="button" id="switchAuth">Register</button>';

  document.getElementById("switchAuth").addEventListener("click", () => {
    showAuth(registering ? "login" : "register");
  });
}

document.getElementById("openLogin").onclick =
  () => showAuth("login");

document.getElementById("openRegister").onclick =
  () => showAuth("register");

loginTab.onclick = () => showAuth("login");
registerTab.onclick = () => showAuth("register");

document.getElementById("closeAuth").onclick = () => {
  if (currentUser) {
    authOverlay.classList.add("hidden");
  } else {
    authMessage.textContent = "Please sign in or register first.";
  }
};

// PASSWORD VISIBILITY
document.getElementById("togglePassword").onclick = () => {
  const visible = passwordInput.type === "text";
  passwordInput.type = visible ? "password" : "text";
  document.getElementById("togglePassword").textContent =
    visible ? "Show" : "Hide";
};

// REGISTRATION AND LOGIN
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const username = usernameInput.value.trim();
  const phone = phoneInput.value.trim();

  authSubmit.disabled = true;
  authMessage.textContent = "Please wait...";

  try {
    if (password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    if (authMode === "register") {
      if (!username) {
        throw new Error("Enter a username.");
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username,
            phone,
            referral_code: document.getElementById("referral").value.trim()
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        currentUser = data.user;
        await loadWallets();
        authOverlay.classList.add("hidden");
        authMessage.textContent = "";
      } else {
        authMessage.textContent =
          "Registration successful. Check your email to confirm your account.";
      }

    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      currentUser = data.user;
      await loadWallets();

      authOverlay.classList.add("hidden");
      authMessage.textContent = "";
    }

  } catch (error) {
    authMessage.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});

// LOAD WALLETS
async function loadWallets() {
  const { data } = await supabase.auth.getSession();
  const session = data.session;

  if (!session) return;

  const response = await fetch("/api/wallet", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${session.access_token}`
    }
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Unable to load wallets.");
  }

  window.quickPesaWallets = {
    demo: Number(result.demoBalance),
    real: Number(result.realBalance)
  };

  updateBalance();
}

// UPDATE BALANCE DISPLAY
function updateBalance() {
  const wallets = window.quickPesaWallets || {
    demo: 0,
    real: 0
  };

  const amount = wallets[currentAccount];

  balance.textContent =
    "KSh " + amount.toLocaleString("en-KE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

  balanceLabel.textContent =
    currentAccount.toUpperCase() + " BALANCE";

  accountSubtitle.textContent =
    currentAccount === "demo"
      ? "Practice account · Virtual funds"
      : "Real account · Wallet balance";

  document.getElementById("tradeModeLabel").textContent =
    currentAccount.toUpperCase();
}

// ACCOUNT SWITCHING
document.getElementById("demoMode").onclick = () => {
  currentAccount = "demo";
  document.getElementById("demoMode").classList.add("active");
  document.getElementById("realMode").classList.remove("active");
  updateBalance();
};

document.getElementById("realMode").onclick = () => {
  currentAccount = "real";
  document.getElementById("realMode").classList.add("active");
  document.getElementById("demoMode").classList.remove("active");
  updateBalance();
};

// INITIAL SESSION CHECK
async function initializeQuickPesa() {
  const { data } = await supabase.auth.getSession();

  if (data.session) {
    currentUser = data.session.user;

    try {
      await loadWallets();
      authOverlay.classList.add("hidden");
    } catch (error) {
      authMessage.textContent = error.message;
      showAuth("login");
    }
  } else {
    showAuth("register");
  }
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    window.quickPesaWallets = null;
    showAuth("login");
  }
});

// START
initializeQuickPesa();
