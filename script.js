document.addEventListener("DOMContentLoaded", () => {

  const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

  if (!window.supabase) {
    console.error("Supabase library failed to load.");
    return;
  }

  const supabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  let currentUser = null;
  let currentAccount = "demo";
  let authMode = "register";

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

  const requiredElements = [
    authOverlay, authForm, authTitle, authDescription,
    authSubmit, authMessage, usernameField, phoneField,
    referralField, loginTab, registerTab, usernameInput,
    emailInput, phoneInput, passwordInput, balance,
    balanceLabel, accountSubtitle
  ];

  if (requiredElements.some(element => !element)) {
    console.error("QuickPesa: One or more required HTML elements are missing.");
    return;
  }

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

    passwordInput.autocomplete = registering
      ? "new-password"
      : "current-password";

    authTitle.textContent = registering
      ? "Create your account"
      : "Welcome back";

    authDescription.textContent = registering
      ? "Start trading with QuickPesa in minutes"
      : "Sign in to your QuickPesa account";

    authSubmit.textContent = registering
      ? "Create Account"
      : "Sign In";

    registerTab.classList.toggle("selected", registering);
    loginTab.classList.toggle("selected", !registering);

    const switchText = document.getElementById("switchAuthText");

    switchText.innerHTML = registering
      ? 'Already have an account? <button type="button" id="switchAuth">Sign in</button>'
      : 'Don\'t have an account? <button type="button" id="switchAuth">Register</button>';

    document.getElementById("switchAuth").addEventListener("click", () => {
      showAuth(registering ? "login" : "register");
    });
  }

  // OPEN LOGIN AND REGISTER
  document.getElementById("openLogin").onclick = () => {
    showAuth("login");
  };

  document.getElementById("openRegister").onclick = () => {
    showAuth("register");
  };

  loginTab.onclick = () => showAuth("login");
  registerTab.onclick = () => showAuth("register");

  // CLOSE AUTH
  document.getElementById("closeAuth").onclick = () => {
    if (currentUser) {
      authOverlay.classList.add("hidden");
    } else {
      authMessage.textContent = "Please sign in or register first.";
    }
  };

  // SHOW / HIDE PASSWORD
  const togglePassword = document.getElementById("togglePassword");

  togglePassword.onclick = () => {
    const visible = passwordInput.type === "text";

    passwordInput.type = visible ? "password" : "text";
    togglePassword.textContent = visible ? "Show" : "Hide";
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
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    const session = data.session;

    if (!session) {
      throw new Error("Please sign in again.");
    }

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

  // UPDATE BALANCE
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
    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) throw error;

      if (data.session) {
        currentUser = data.session.user;
        await loadWallets();
        authOverlay.classList.add("hidden");
      } else {
        showAuth("register");
      }

    } catch (error) {
      console.error("QuickPesa initialization error:", error);
      showAuth("login");
      authMessage.textContent = error.message;
    }
  }

  // SIGN OUT LISTENER
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      currentUser = null;
      window.quickPesaWallets = null;
      showAuth("login");
    }
  });

  // START
  initializeQuickPesa();

});
