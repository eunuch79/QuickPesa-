
// QUICKPESA FRONT-END
// Supabase handles authentication. Trading below is DEMO simulation only.

const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";
const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);

const state = {
  mode: "demo",
  page: "trade",
  user: null,
  demoBalance: Number(localStorage.getItem("qp_demo_balance") || 10000),
  price: 1.08500,
  prices: {
    "EUR/USD": 1.08500,
    "GBP/USD": 1.27000,
    "USD/JPY": 149.500,
    "AUD/USD": 0.65500,
    "USD/CHF": 0.88500,
    "EUR/GBP": 0.85500
  },
  trades: JSON.parse(localStorage.getItem("qp_demo_trades") || "[]"),
  busy: false
};

const guestActions = $("guestActions");
const userActions = $("userActions");
const authOverlay = $("authOverlay");
const authForm = $("authForm");

let authMode = "login";
let chartTimer = null;

function money(value) {
  return "KSh " + Number(value).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function setAuthMessage(message, good = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = good ? "#08b981" : "#ef727c";
}

function showAuth(mode = "login") {
  authOverlay.setAttribute("aria-hidden", "false");
  setAuthMode(mode);
}

function hideAuth() {
  authOverlay.setAttribute("aria-hidden", "true");
}

function setAuthMode(mode) {
  authMode = mode;
  const register = mode === "register";

  $("authTitle").textContent = register ? "Create your account" : "Welcome back";
  $("authDescription").textContent = register
    ? "Create your QuickPesa account"
    : "Sign in to your QuickPesa account";

  $("authSubmit").textContent = register ? "Create Account" : "Login";

  $("usernameField").classList.toggle("hidden", !register);
  $("phoneField").classList.toggle("hidden", !register);
  $("referralField").classList.toggle("hidden", !register);

  $("username").required = register;

  $("loginTab").classList.toggle("selected", !register);
  $("registerTab").classList.toggle("selected", register);

  $("switchAuthText").firstChild.textContent = register
    ? "Already have an account? "
    : "Don't have an account? ";

  $("switchAuth").textContent = register ? "Sign in" : "Register";
  $("password").autocomplete = register ? "new-password" : "current-password";

  authForm.reset();
  setAuthMessage("");
}

function syncAccountUI() {
  const loggedIn = !!state.user;

  guestActions.classList.toggle("hidden", loggedIn);
  userActions.classList.toggle("hidden", !loggedIn);

  const name = state.user?.user_metadata?.username ||
    state.user?.email?.split("@")[0] ||
    "Account";

  $("headerUsername").textContent = name;
  $("drawerName").textContent = name;
  $("profileName").textContent = name;
  $("profileEmail").textContent = state.user?.email || "Not signed in";
  $("profileStatus").textContent = loggedIn ? "Signed in" : "Guest";
  $("profileAvatar").textContent = name.charAt(0).toUpperCase();
  $("drawerAvatar").textContent = name.charAt(0).toUpperCase();

  $("accountSubtitle").textContent = loggedIn
    ? `Welcome, ${name}`
    : "Practice account · Virtual funds";

  renderBalance();
}

function renderBalance() {
  const demo = state.mode === "demo";

  $("balanceLabel").textContent = demo ? "DEMO BALANCE" : "REAL BALANCE";
  $("balance").textContent = demo ? money(state.demoBalance) : "Not connected";

  $("tradeModeLabel").textContent = demo ? "DEMO" : "REAL";
  $("tradeModeLabel").classList.toggle("real-pill", !demo);

  $("drawerBalance").textContent = demo
    ? money(state.demoBalance)
    : "Real wallet not connected";

  $("buyBtn").disabled = !demo || state.busy;
  $("sellBtn").disabled = !demo || state.busy;

  $("tradeMessage").textContent = demo
    ? "Choose BUY or SELL to place a 10-second demo trade."
    : "Real-money trading is not connected. Switch to DEMO to practise.";
}

function navigate(page) {
  const target = $(page + "Page");
  if (!target) return;

  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  target.classList.add("active");

  state.page = page;

  document.querySelectorAll(".nav-item").forEach(b =>
    b.classList.toggle("active", b.dataset.target === page)
  );

  closeDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (page === "history") renderHistory("fullHistoryList");
}

function openDrawer() {
  $("accountDrawer").classList.add("open");
  $("drawerBackdrop").classList.add("open");
}

function closeDrawer() {
  $("accountDrawer").classList.remove("open");
  $("drawerBackdrop").classList.remove("open");
}

function renderHistory(containerId = "historyList") {
  const el = $(containerId);

  if (!state.trades.length) {
    el.innerHTML = '<p class="empty-state">No demo trades yet.</p>';
    return;
  }

  const rows = state.trades.slice(
    0,
    containerId === "historyList" ? 5 : 100
  );

  el.innerHTML = rows.map(t => `
    <div class="history-row">
      <div>
        <strong>${t.direction} · ${escapeHTML(t.market)}</strong>
        <small>${new Date(t.time).toLocaleString()} · ${money(t.stake)}</small>
      </div>
      <strong class="${t.result === "WON" ? "result-win" : "result-loss"}">
        ${t.result === "WON" ? "+" : "−"}
        ${money(t.result === "WON" ? t.profit : t.stake)}
      </strong>
    </div>
  `).join("");
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function updateStakeUI() {
  const amount = Math.max(0, Number($("stake").value) || 0);

  $("summaryStake").textContent = money(amount);

  document.querySelectorAll(".quick-amounts button").forEach(b =>
    b.classList.toggle("chosen", Number(b.dataset.amount) === amount)
  );
}

function drawChart() {
  const svg = $("priceChart");
  const values = [];
  let p = 130;

  for (let i = 0; i < 24; i++) {
    const open = p;
    p += (Math.random() - .48) * 25;

    const close = p;
    const high = Math.min(245, Math.max(open, close) + Math.random() * 18 + 4);
    const low = Math.max(10, Math.min(open, close) - Math.random() * 18 - 4);

    values.push({ open, close, high, low });
  }

  let markup = "";

  for (let y = 45; y < 260; y += 43) {
    markup += `<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="#182335" stroke-width="1"/>`;
  }

  for (let x = 50; x < 600; x += 100) {
    markup += `<line x1="${x}" y1="0" x2="${x}" y2="260" stroke="#182335" stroke-width="1"/>`;
  }

  values.forEach((c, i) => {
    const x = 10 + i * 25;
    const up = c.close < c.open;
    const color = up ? "#ef4444" : "#08b981";
    const top = Math.min(c.open, c.close);
    const h = Math.max(4, Math.abs(c.close - c.open));

    markup += `
      <line x1="${x + 7}" y1="${c.high}" x2="${x + 7}" y2="${c.low}" stroke="${color}" stroke-width="1.5"/>
      <rect x="${x}" y="${top}" width="14" height="${h}" rx="1" fill="${color}"/>
    `;
  });

  svg.innerHTML = markup;
}

function updatePrice() {
  const pair = $("marketSelect").value;
  const base = state.prices[pair] || 1.085;
  const decimals = pair.includes("JPY") ? 3 : 5;

  state.price = Math.max(
    0.0001,
    state.price + (Math.random() - .5) * base * .00012
  );

  const price = state.price.toFixed(decimals);

  $("marketSubtitle").textContent = pair + " Market";
  $("marketPrice").textContent = price;
  $("tradePrice").textContent = price;
  $("summaryPrice").textContent = price;
  $("marketChange").textContent = "Simulated price";

  drawChart();
}

async function placeDemoTrade(direction) {
  if (state.mode !== "demo") {
    $("tradeMessage").textContent = "Real trading is not connected. Switch to DEMO.";
    return;
  }

  if (state.busy) return;

  if (!state.user) {
    showAuth("login");
    setAuthMessage("Please log in to use your demo account.");
    return;
  }

  const stake = Number($("stake").value);

  if (!Number.isFinite(stake) || stake < 10 || stake > 50000) {
    $("tradeMessage").textContent = "Enter a stake between KSh 10 and KSh 50,000.";
    return;
  }

  if (stake > state.demoBalance) {
    $("tradeMessage").textContent = "Insufficient demo balance.";
    return;
  }

  state.busy = true;
  renderBalance();

  state.demoBalance -= stake;
  localStorage.setItem("qp_demo_balance", String(state.demoBalance));
  renderBalance();

  const startPrice = state.price;
  const pair = $("marketSelect").value;

  let remaining = 10;

  $("tradeMessage").textContent =
    `${direction} demo trade running · ${remaining}s remaining`;

  const timer = setInterval(() => {
    remaining--;
    $("tradeMessage").textContent =
      `${direction} demo trade running · ${remaining}s remaining`;
  }, 1000);

  await new Promise(resolve => setTimeout(resolve, 10000));
  clearInterval(timer);

  // Simulated price movement for DEMO practice only.
  const movement = (Math.random() - .49) * startPrice * .0008;

  state.price = Math.max(.0001, startPrice + movement);

  const won = direction === "BUY"
    ? state.price > startPrice
    : state.price < startPrice;

  const profit = won ? stake * .8 : 0;

  if (won) state.demoBalance += stake + profit;

  const trade = {
    id: Date.now(),
    direction,
    market: pair,
    stake,
    profit,
    result: won ? "WON" : "LOST",
    time: new Date().toISOString(),
    openPrice: startPrice,
    closePrice: state.price
  };

  state.trades.unshift(trade);
  state.trades = state.trades.slice(0, 100);

  localStorage.setItem("qp_demo_balance", String(state.demoBalance));
  localStorage.setItem("qp_demo_trades", JSON.stringify(state.trades));

  state.busy = false;

  renderBalance();
  renderHistory();
  updatePrice();

  $("tradeMessage").textContent = won
    ? `Demo result: WON · Profit ${money(profit)} (80% simulated payout).`
    : `Demo result: LOST · ${money(stake)} deducted from practice balance.`;
}

// Authentication controls
document.querySelectorAll("#openLogin").forEach(b =>
  b.addEventListener("click", () => showAuth("login"))
);

$("openRegister").addEventListener("click", () => showAuth("register"));
$("closeAuth").addEventListener("click", hideAuth);
$("loginTab").addEventListener("click", () => setAuthMode("login"));
$("registerTab").addEventListener("click", () => setAuthMode("register"));

$("switchAuth").addEventListener("click", () =>
  setAuthMode(authMode === "login" ? "register" : "login")
);

$("togglePassword").addEventListener("click", () => {
  const p = $("password");
  p.type = p.type === "password" ? "text" : "password";
  $("togglePassword").textContent = p.type === "password" ? "Show" : "Hide";
});

async function afterLogin(user, showWelcome = false) {
  state.user = user;
  syncAccountUI();
  hideAuth();

  if (showWelcome) {
    $("welcomeTitle").textContent =
      `Welcome, ${user.user_metadata?.username || user.email?.split("@")[0] || "Trader"}!`;

    $("welcomeModal").classList.remove("hidden");
  }
}

authForm.addEventListener("submit", async e => {
  e.preventDefault();

  const email = $("email").value.trim().toLowerCase();
  const password = $("password").value;
  const username = $("username").value.trim();
  const phone = $("phone").value.trim();
  const referral = $("referral").value.trim();

  if (authMode === "register" && !username) {
    setAuthMessage("Enter a username.");
    return;
  }

  if (password.length < 6) {
    setAuthMessage("Password must contain at least 6 characters.");
    return;
  }

  const submit = $("authSubmit");
  submit.disabled = true;
  submit.textContent = "PLEASE WAIT...";
  setAuthMessage("");

  try {
    if (authMode === "register") {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: { username, phone, referral }
        }
      });

      if (error) throw error;

      if (!data.session) {
        setAuthMessage("Account created. Email confirmation is enabled in Supabase, so confirm your email before logging in.");
        return;
      }

      await afterLogin(data.user, true);

    } else {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      await afterLogin(data.user, false);
    }

  } catch (err) {
    setAuthMessage(err.message || "Authentication failed.");

  } finally {
    submit.disabled = false;
    submit.textContent = authMode === "register" ? "Create Account" : "Login";
  }
});

async function checkSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  if (data.session) {
    await afterLogin(data.session.user, false);
  } else {
    state.user = null;
    syncAccountUI();
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    state.user = null;
    syncAccountUI();
    showAuth("login");
  } else if (event === "SIGNED_IN" && session) {
    state.user = session.user;
    syncAccountUI();
  }
});

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("Could not log out: " + error.message);
    return;
  }

  state.user = null;
  syncAccountUI();
  closeDrawer();
  showAuth("login");
}

// Navigation and drawer
document.querySelectorAll(".nav-item").forEach(b =>
  b.addEventListener("click", () => navigate(b.dataset.target))
);

document.querySelectorAll(".drawer-links button").forEach(b =>
  b.addEventListener("click", () => navigate(b.dataset.target))
);

document.querySelectorAll("[data-back]").forEach(b =>
  b.addEventListener("click", () => navigate(b.dataset.back))
);

$("openMenu").addEventListener("click", openDrawer);
$("closeMenu").addEventListener("click", closeDrawer);
$("drawerBackdrop").addEventListener("click", closeDrawer);

$("drawerLogout").addEventListener("click", logout);
$("profileLogout").addEventListener("click", logout);
$("viewAllHistory").addEventListener("click", () => navigate("history"));

// Account modes
$("demoMode").addEventListener("click", () => {
  state.mode = "demo";
  $("demoMode").classList.add("active");
  $("realMode").classList.remove("active");
  renderBalance();
});

$("realMode").addEventListener("click", () => {
  state.mode = "real";
  $("realMode").classList.add("active");
  $("demoMode").classList.remove("active");
  renderBalance();
});

$("depositBtn").addEventListener("click", () => navigate("deposit"));

// Stake controls
$("stake").addEventListener("input", updateStakeUI);

document.querySelectorAll(".quick-amounts button").forEach(b =>
  b.addEventListener("click", () => {
    $("stake").value = b.dataset.amount;
    updateStakeUI();
  })
);

$("stakeMinus").addEventListener("click", () => {
  $("stake").value = Math.max(10, (Number($("stake").value) || 10) - 10);
  updateStakeUI();
});

$("stakePlus").addEventListener("click", () => {
  $("stake").value = Math.min(50000, (Number($("stake").value) || 0) + 10);
  updateStakeUI();
});

$("stakeMin").addEventListener("click", () => {
  $("stake").value = 10;
  updateStakeUI();
});

$("stakeMax").addEventListener("click", () => {
  $("stake").value = Math.min(50000, state.demoBalance);
  updateStakeUI();
});

$("buyBtn").addEventListener("click", () => placeDemoTrade("BUY"));
$("sellBtn").addEventListener("click", () => placeDemoTrade("SELL"));

$("marketSelect").addEventListener("change", () => {
  state.price = state.prices[$("marketSelect").value];
  updatePrice();
});

// Welcome modal
function closeWelcome() {
  $("welcomeModal").classList.add("hidden");
}

$("closeWelcome").addEventListener("click", closeWelcome);
$("welcomeContinue").addEventListener("click", closeWelcome);

// Initial state
$("usernameField").classList.add("hidden");
$("phoneField").classList.add("hidden");
$("referralField").classList.add("hidden");

renderBalance();
renderHistory();
updateStakeUI();
drawChart();
checkSession();

updatePrice();
chartTimer = setInterval(updatePrice, 3000);
                 
