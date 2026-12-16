
 // QUICKPESA FRONT-END
// Supabase authentication + DEMO trading simulation only.

const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";
const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);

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
  busy: false,
  chatMessages: JSON.parse(localStorage.getItem("qp_chat_messages") || "[]")
};

let authMode = "login";
let chartTimer = null;

function money(value) {
  return "KSh " + Number(value).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

// AUTHENTICATION

function setAuthMessage(message, good = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = good ? "#08b981" : "#ef727c";
}

function showAuth(mode = "login") {
  $("authOverlay").classList.add("show");
  $("authOverlay").setAttribute("aria-hidden", "false");
  setAuthMode(mode);
}

function hideAuth() {
  $("authOverlay").classList.remove("show");
  $("authOverlay").setAttribute("aria-hidden", "true");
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

const guestActions = $("guestActions");
const userActions = $("userActions");
const authForm = $("authForm");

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

authForm.addEventListener("submit", async event => {
  event.preventDefault();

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
        setAuthMessage(
          "Account created. Confirm your email if email confirmation is enabled in Supabase."
        );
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

  } catch (error) {
    setAuthMessage(error.message || "Authentication failed.");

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
    await afterLogin(data.session.user);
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

// NAVIGATION

function navigate(page) {
  const target = $(page + "Page");
  if (!target) return;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  target.classList.add("active");
  state.page = page;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.target === page);
  });

  closeDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (page === "history") renderHistory("fullHistoryList");
  if (page === "chat") renderChat();
}

function openDrawer() {
  $("accountDrawer").classList.add("open");
  $("drawerBackdrop").classList.add("show");
}

function closeDrawer() {
  $("accountDrawer").classList.remove("open");
  $("drawerBackdrop").classList.remove("show");
}

// HISTORY

function renderHistory(containerId = "historyList") {
  const element = $(containerId);

  if (!element) return;

  if (!state.trades.length) {
    element.innerHTML = '<p class="empty-state">No demo trades yet.</p>';
    return;
  }

  const rows = state.trades.slice(
    0,
    containerId === "historyList" ? 5 : 100
  );

  element.innerHTML = rows.map(trade => `
    <div class="history-row">
      <div>
        <strong>${trade.direction} · ${escapeHTML(trade.market)}</strong>
        <small>${new Date(trade.time).toLocaleString()} · ${money(trade.stake)}</small>
      </div>
      <strong class="${trade.result === "WON" ? "result-win" : "result-loss"}">
        ${trade.result === "WON" ? "+" : "−"}
        ${money(trade.result === "WON" ? trade.profit : trade.stake)}
      </strong>
    </div>
  `).join("");
}

// CHART

const chartConfig = {
  width: 600,
  height: 360,
  candleCount: 24,
  spacing: 25,
  candleWidth: 16,
  candles: [],
  currentPrice: 180
};

function createCandle(open) {
  const close = Math.max(
    60,
    Math.min(300, open + (Math.random() - 0.5) * 14)
  );

  const top = Math.min(open, close);
  const bottom = Math.max(open, close);

  return {
    open,
    close,
    high: Math.max(45, top - (2 + Math.random() * 6)),
    low: Math.min(315, bottom + (2 + Math.random() * 6)),
    age: 0
  };
}

function initializeChart() {
  chartConfig.candles = [];

  let price = 180;

  for (let i = 0; i < chartConfig.candleCount; i++) {
    const candle = createCandle(price);
    chartConfig.candles.push(candle);
    price = candle.close;
  }

  chartConfig.currentPrice = price;
}

function drawChart() {
  const svg = $("priceChart");
  if (!svg) return;

  const width = chartConfig.width;
  const height = chartConfig.height;

  let markup = "";

  // Horizontal grid lines
  for (let y = 40; y < height; y += 45) {
    markup += `
      <line
        x1="0"
        y1="${y}"
        x2="${width}"
        y2="${y}"
        stroke="#263449"
        stroke-width="1.5"
      />
    `;
  }

  // Vertical grid lines
  for (let x = 50; x < width; x += 100) {
    markup += `
      <line
        x1="${x}"
        y1="0"
        x2="${x}"
        y2="${height}"
        stroke="#263449"
        stroke-width="1.5"
      />
    `;
  }

  // Candlesticks
  chartConfig.candles.forEach((candle, index) => {
    const x = 5 + index * chartConfig.spacing;
    const center = x + chartConfig.candleWidth / 2;

    const color = candle.close >= candle.open
      ? "#08b981"
      : "#ef4444";

    const top = Math.min(candle.open, candle.close);
    const bodyHeight = Math.max(
      4,
      Math.abs(candle.close - candle.open)
    );

    const bottom = top + bodyHeight;

    markup += `
      <line
        x1="${center}"
        y1="${Math.max(5, candle.high)}"
        x2="${center}"
        y2="${Math.min(355, candle.low)}"
        stroke="${color}"
        stroke-width="2.5"
        stroke-linecap="round"
      />

      <rect
        x="${x}"
        y="${top}"
        width="${chartConfig.candleWidth}"
        height="${bodyHeight}"
        rx="1"
        fill="${color}"
      />
    `;
  });

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.innerHTML = markup;
}

function animateChart() {
  if (!chartConfig.candles.length) {
    initializeChart();
  }

  const candles = chartConfig.candles;
  const current = candles[candles.length - 1];

  // Small continuous upward and downward movement
  const movement = (Math.random() - 0.5) * 7;

  chartConfig.currentPrice = Math.max(
    60,
    Math.min(300, chartConfig.currentPrice + movement)
  );

  current.close = chartConfig.currentPrice;
  current.age++;

  // Keep wicks short
  const top = Math.min(current.open, current.close);
  const bottom = Math.max(current.open, current.close);

  current.high = Math.max(
    45,
    Math.min(current.high, top - (2 + Math.random() * 5))
  );

  current.low = Math.min(
    315,
    Math.max(current.low, bottom + (2 + Math.random() * 5))
  );

  // Form the next candle
  if (current.age >= 6) {
    candles.push(createCandle(chartConfig.currentPrice));

    if (candles.length > chartConfig.candleCount) {
      candles.shift();
    }
  }

  drawChart();
}

function updatePrice() {
  const pair = $("marketSelect").value;
  const base = state.prices[pair] || 1.085;
  const decimals = pair.includes("JPY") ? 3 : 5;

  state.price = Math.max(
    0.0001,
    state.price + (Math.random() - 0.5) * base * 0.00004
  );

  const price = state.price.toFixed(decimals);

  $("marketSubtitle").textContent = pair + " Market";
  $("marketPrice").textContent = price;
  $("summaryPrice").textContent = price;
  $("marketChange").textContent = "Simulated price";

  animateChart();
}

// STAKE CONTROLS

function updateStakeUI() {
  const amount = Math.max(0, Number($("stake").value) || 0);

  $("summaryStake").textContent = money(amount);

  document.querySelectorAll(".quick-amounts button").forEach(button => {
    button.classList.toggle(
      "chosen",
      Number(button.dataset.amount) === amount
    );
  });
}

// DEMO TRADING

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
    $("tradeMessage").textContent =
      "Enter a stake between KSh 10 and KSh 50,000.";
    return;
  }

  if (stake > state.demoBalance) {
    $("tradeMessage").textContent = "Insufficient demo balance.";
    return;
  }

  state.busy = true;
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

  const movement = (Math.random() - 0.49) * startPrice * 0.0008;
  state.price = Math.max(0.0001, startPrice + movement);

  const won = direction === "BUY"
    ? state.price > startPrice
    : state.price < startPrice;

  const profit = won ? stake * 0.8 : 0;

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

// CHAT

function renderChat() {
  const container = $("chatMessages");
  if (!container) return;

  if (!state.chatMessages.length) {
    container.innerHTML = `
      <div class="chat-empty">
        <span>▢</span>
        <h3>Welcome to QuickPesa Support</h3>
        <p>No messages yet.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = state.chatMessages.map(message => `
    <div class="chat-message">
      <p>${escapeHTML(message.text)}</p>
      <small>${new Date(message.time).toLocaleString()}</small>
    </div>
  `).join("");
}

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = $("chatInput");
  const message = input.value.trim();

  if (!message) return;

  state.chatMessages.push({
    text: message,
    time: new Date().toISOString()
  });

  state.chatMessages = state.chatMessages.slice(-100);

  localStorage.setItem(
    "qp_chat_messages",
    JSON.stringify(state.chatMessages)
  );

  input.value = "";
  renderChat();
});

// This is local-only chat history, not a message delivered to support.

// TOP TRADERS PERIOD FILTERS

document.querySelectorAll(".period-tabs button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".period-tabs button").forEach(item => {
      item.classList.remove("selected");
    });

    button.classList.add("selected");
  });
});

// DARK THEME SWITCH

$("darkThemeToggle").addEventListener("click", () => {
  document.body.classList.toggle("light-theme");

  const enabled = document.body.classList.contains("light-theme");

  localStorage.setItem("qp_light_theme", enabled ? "yes" : "no");

  $("darkThemeToggle").querySelector("b").textContent =
    enabled ? "○" : "●";
});

if (localStorage.getItem("qp_light_theme") === "yes") {
  document.body.classList.add("light-theme");
  $("darkThemeToggle").querySelector("b").textContent = "○";
}

// EVENT LISTENERS

$("openLogin").addEventListener("click", () => showAuth("login"));
$("openRegister").addEventListener("click", () => showAuth("register"));

$("closeAuth").addEventListener("click", hideAuth);

$("loginTab").addEventListener("click", () => setAuthMode("login"));
$("registerTab").addEventListener("click", () => setAuthMode("register"));

$("switchAuth").addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "register" : "login");
});

$("togglePassword").addEventListener("click", () => {
  const password = $("password");
  password.type = password.type === "password" ? "text" : "password";
  $("togglePassword").textContent =
    password.type === "password" ? "Show" : "Hide";
});

// NAVIGATION

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.target));
});

document.querySelectorAll(".drawer-links button[data-target]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.target));
});

document.querySelectorAll("[data-back]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.back));
});

$("openMenu").addEventListener("click", openDrawer);
$("closeMenu").addEventListener("click", closeDrawer);
$("drawerBackdrop").addEventListener("click", closeDrawer);

$("drawerLogout").addEventListener("click", logout);
$("profileLogout").addEventListener("click", logout);

$("viewAllHistory").addEventListener("click", () => navigate("history"));

// ACCOUNT MODE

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

// STAKE BUTTONS

$("stake").addEventListener("input", updateStakeUI);

document.querySelectorAll(".quick-amounts button").forEach(button => {
  button.addEventListener("click", () => {
    $("stake").value = button.dataset.amount;
    updateStakeUI();
  });
});

$("stakeMinus").addEventListener("click", () => {
  $("stake").value = Math.max(
    10,
    (Number($("stake").value) || 10) - 10
  );
  updateStakeUI();
});

$("stakePlus").addEventListener("click", () => {
  $("stake").value = Math.min(
    50000,
    (Number($("stake").value) || 0) + 10
  );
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

// TRADE BUTTONS

$("buyBtn").addEventListener("click", () => placeDemoTrade("BUY"));
$("sellBtn").addEventListener("click",
