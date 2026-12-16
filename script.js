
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
let candleTimer = null;

// GENERAL FUNCTIONS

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
  const element = $("authMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = good ? "#08b981" : "#ef727c";
}

function showAuth(mode = "login") {
  const overlay = $("authOverlay");
  if (!overlay) return;

  overlay.classList.add("show");
  overlay.setAttribute("aria-hidden", "false");
  setAuthMode(mode);
}

function hideAuth() {
  const overlay = $("authOverlay");
  if (!overlay) return;

  overlay.classList.remove("show");
  overlay.setAttribute("aria-hidden", "true");
}

function setAuthMode(mode) {
  authMode = mode;
  const register = mode === "register";

  if ($("authTitle")) {
    $("authTitle").textContent = register
      ? "Create your account"
      : "Welcome back";
  }

  if ($("authDescription")) {
    $("authDescription").textContent = register
      ? "Create your QuickPesa account"
      : "Sign in to your QuickPesa account";
  }

  if ($("authSubmit")) {
    $("authSubmit").textContent = register ? "Create Account" : "Login";
  }

  ["usernameField", "phoneField", "referralField"].forEach(id => {
    $(id)?.classList.toggle("hidden", !register);
  });

  if ($("username")) $("username").required = register;

  $("loginTab")?.classList.toggle("selected", !register);
  $("registerTab")?.classList.toggle("selected", register);

  if ($("switchAuthText")) {
    $("switchAuthText").firstChild.textContent = register
      ? "Already have an account? "
      : "Don't have an account? ";
  }

  if ($("switchAuth")) {
    $("switchAuth").textContent = register ? "Sign in" : "Register";
  }

  if ($("password")) {
    $("password").autocomplete = register
      ? "new-password"
      : "current-password";
  }

  $("authForm")?.reset();
  setAuthMessage("");
}

const guestActions = $("guestActions");
const userActions = $("userActions");
const authForm = $("authForm");

function syncAccountUI() {
  const loggedIn = !!state.user;

  guestActions?.classList.toggle("hidden", loggedIn);
  userActions?.classList.toggle("hidden", !loggedIn);

  const name = state.user?.user_metadata?.username ||
    state.user?.email?.split("@")[0] ||
    "Account";

  if ($("headerUsername")) $("headerUsername").textContent = name;
  if ($("drawerName")) $("drawerName").textContent = name;
  if ($("profileName")) $("profileName").textContent = name;

  if ($("profileEmail")) {
    $("profileEmail").textContent = state.user?.email || "Not signed in";
  }

  if ($("profileStatus")) {
    $("profileStatus").textContent = loggedIn ? "Signed in" : "Guest";
  }

  if ($("profileAvatar")) {
    $("profileAvatar").textContent = name.charAt(0).toUpperCase();
  }

  if ($("drawerAvatar")) {
    $("drawerAvatar").textContent = name.charAt(0).toUpperCase();
  }

  if ($("accountSubtitle")) {
    $("accountSubtitle").textContent = loggedIn
      ? `Welcome, ${name}`
      : "Practice account · Virtual funds";
  }

  renderBalance();
}

function renderBalance() {
  const demo = state.mode === "demo";

  if ($("balanceLabel")) {
    $("balanceLabel").textContent = demo ? "DEMO BALANCE" : "REAL BALANCE";
  }

  if ($("balance")) {
    $("balance").textContent = demo
      ? money(state.demoBalance)
      : "Not connected";
  }

  if ($("tradeModeLabel")) {
    $("tradeModeLabel").textContent = demo ? "DEMO" : "REAL";
    $("tradeModeLabel").classList.toggle("real-pill", !demo);
  }

  if ($("drawerBalance")) {
    $("drawerBalance").textContent = demo
      ? money(state.demoBalance)
      : "Real wallet not connected";
  }

  if ($("buyBtn")) $("buyBtn").disabled = !demo || state.busy;
  if ($("sellBtn")) $("sellBtn").disabled = !demo || state.busy;

  if ($("tradeMessage") && !state.busy) {
    $("tradeMessage").textContent = demo
      ? "Choose BUY or SELL to place a 10-second demo trade."
      : "Real-money trading is not connected. Switch to DEMO to practise.";
  }
}

async function afterLogin(user, showWelcome = false) {
  state.user = user;
  syncAccountUI();
  hideAuth();

  if (showWelcome && $("welcomeModal")) {
    $("welcomeTitle").textContent =
      `Welcome, ${user.user_metadata?.username || user.email?.split("@")[0] || "Trader"}!`;

    $("welcomeModal").classList.remove("hidden");
  }
}

authForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("email").value.trim().toLowerCase();
  const password = $("password").value;
  const username = $("username").value.trim();
  const phone = $("phone").value.trim();
  const referral = $("referral").value.trim();

  if (!email) {
    setAuthMessage("Enter your email address.");
    return;
  }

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
          "Account created, but Supabase email confirmation is still enabled. Check your Supabase authentication settings."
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
    submit.textContent = authMode === "register"
      ? "Create Account"
      : "Login";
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
  $("accountDrawer")?.classList.add("open");
  $("drawerBackdrop")?.classList.add("show");
}

function closeDrawer() {
  $("accountDrawer")?.classList.remove("open");
  $("drawerBackdrop")?.classList.remove("show");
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
        <strong>${escapeHTML(trade.direction)} · ${escapeHTML(trade.market)}</strong>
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

let chartCandles = [];
let chartPrice = 1.08500;
let chartMarket = "EUR/USD";

function getPriceDecimals(market) {
  return market.includes("JPY") ? 3 : 5;
}

function formatChartPrice(value) {
  return Number(value).toFixed(getPriceDecimals(chartMarket));
}

function createCandle(open) {
  const volatility = Math.max(Math.abs(open) * 0.0002, 0.00001);
  const change = (Math.random() - 0.48) * volatility;
  const close = open + change;

  const wickUp = Math.random() * volatility * 0.2;
  const wickDown = Math.random() * volatility * 0.2;

  return {
    open,
    close,
    high: Math.max(open, close) + wickUp,
    low: Math.min(open, close) - wickDown
  };
}

function initializeChart() {
  chartMarket = $("marketSelect")?.value || "EUR/USD";
  chartPrice = state.prices[chartMarket] || 1.08500;

  chartCandles = [];

  let price = chartPrice - Math.max(Math.abs(chartPrice) * 0.001, 0.0001);

  for (let i = 0; i < 32; i++) {
    const candle = createCandle(price);
    chartCandles.push(candle);
    price = candle.close;
  }

  chartPrice = price;
  state.price = price;
  state.prices[chartMarket] = price;

  drawChart();

  if (candleTimer) clearInterval(candleTimer);
  candleTimer = setInterval(moveCandles, 1000);
}

function drawChart() {
  const svg = $("priceChart");
  if (!svg) return;

  const width = 600;
  const height = 360;
  const top = 15;
  const bottom = 325;
  const candleWidth = 11;
  const gap = 7;
  const step = candleWidth + gap;

  const values = chartCandles.flatMap(c => [c.high, c.low]);
  if (!values.length) return;

  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const range = Math.max(highest - lowest, Math.abs(highest) * 0.0001);
  const padding = range * 0.18;

  const maxPrice = highest + padding;
  const minPrice = lowest - padding;

  const y = value =>
    bottom - ((value - minPrice) / (maxPrice - minPrice)) * (bottom - top);

  let html = "";

  for (let i = 0; i < 5; i++) {
    const lineY = top + i * ((bottom - top) / 4);

    html += `
      <line x1="0" y1="${lineY}" x2="${width}" y2="${lineY}"
        stroke="#283449" stroke-width="1" stroke-dasharray="3 5"/>
    `;
  }

  chartCandles.forEach((candle, index) => {
    const x = 8 + index * step;
    const bullish = candle.close >= candle.open;
    const color = bullish ? "#08b981" : "#ef4444";

    const openY = y(candle.open);
    const closeY = y(candle.close);
    const highY = y(candle.high);
    const lowY = y(candle.low);

    const bodyY = Math.min(openY, closeY);
    const bodyHeight = Math.max(Math.abs(closeY - openY), 3);

    html += `
      <line x1="${x + candleWidth / 2}" y1="${highY}"
        x2="${x + candleWidth / 2}" y2="${lowY}"
        stroke="${color}" stroke-width="1.5"/>

      <rect x="${x}" y="${bodyY}"
        width="${candleWidth}" height="${bodyHeight}"
        fill="${color}" rx="1"/>
    `;
  });

  const last = chartCandles[chartCandles.length - 1];
  const currentY = y(last.close);

  html += `
    <line x1="0" y1="${currentY}" x2="${width}" y2="${currentY}"
      stroke="#3978ff" stroke-width="1" stroke-dasharray="5 4"/>

    <text x="590" y="${Math.max(12, currentY - 5)}"
      text-anchor="end" fill="#3978ff" font-size="11">
      ${formatChartPrice(last.close)}
    </text>
  `;

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = html;
}

function moveCandles() {
  if (!chartCandles.length) return;

  const last = chartCandles[chartCandles.length - 1];

  const volatility = Math.max(Math.abs(last.close) * 0.00008, 0.00001);
  const movement = (Math.random() - 0.48) * volatility;
  const nextPrice = last.close + movement;

  last.close = nextPrice;
  last.high = Math.max(last.high, nextPrice);
  last.low = Math.min(last.low, nextPrice);

  chartPrice = nextPrice;
  state.price = nextPrice;
  state.prices[chartMarket] = nextPrice;

  drawChart();
}

function updatePrice() {
  const marketSelect = $("marketSelect");
  if (!marketSelect) return;

  const selectedMarket = marketSelect.value;

  if (selectedMarket !== chartMarket) {
    initializeChart();
  }

  if ($("currentPrice")) {
    $("currentPrice").textContent = formatChartPrice(chartPrice);
  }

  if ($("selectedMarket")) {
    $("selectedMarket").textContent = chartMarket;
  }
}

// STAKE CONTROLS

function updateStakeDisplay() {
  const stakeInput = $("stakeInput");
  if (!stakeInput) return;

  let stake = Number(stakeInput.value);

  if (!Number.isFinite(stake)) stake = 10;

  if ($("summaryStake")) {
    $("summaryStake").textContent = money(stake);
  }

  document.querySelectorAll("[data-amount]").forEach(button => {
    button.classList.toggle(
      "chosen",
      Number(button.dataset.amount) === stake
    );
  });
}

function changeStake(amount) {
  const stakeInput = $("stakeInput");
  if (!stakeInput) return;

  const current = Number(stakeInput.value) || 10;

  stakeInput.value = Math.min(
    50000,
    Math.max(10, current + amount)
  );

  updateStakeDisplay();
}

// TRADING

function saveTrades() {
  localStorage.setItem("qp_demo_trades", JSON.stringify(state.trades));
}

function saveBalance() {
  localStorage.setItem("qp_demo_balance", String(state.demoBalance));
  renderBalance();
}

function placeTrade(direction) {
  if (state.mode !== "demo") {
    $("tradeMessage").textContent = "Real trading is not connected.";
    return;
  }

  if (state.busy) return;

  const stakeInput = $("stakeInput");
  const stake = Number(stakeInput?.value);

  if (!Number.isFinite(stake) || stake < 10 || stake > 50000) {
    $("tradeMessage").textContent =
      "Enter a stake between KSh 10 and KSh 50,000.";
    return;
  }

  if (stake > state.demoBalance) {
    $("tradeMessage").textContent = "Insufficient demo balance.";
    return;
  }

  const market = $("marketSelect")?.value || "EUR/USD";
  const entryPrice = state.prices[market] || chartPrice;

  state.busy = true;
  state.demoBalance -= stake;
  saveBalance();

  $("buyBtn").disabled = true;
  $("sellBtn").disabled = true;

  let remaining = 10;
  $("tradeMessage").textContent =
    `${direction} trade placed. ${remaining} seconds remaining...`;

  const countdown = setInterval(() => {
    remaining--;

    if (remaining > 0) {
      $("tradeMessage").textContent =
        `${direction} trade placed. ${remaining} seconds remaining...`;
    }
  }, 1000);

  const trade = {
    direction,
    market,
    stake,
    entryPrice,
    result: "PENDING",
    profit: 0,
    time: new Date().toISOString()
  };

  setTimeout(() => {
    clearInterval(countdown);

    const exitPrice = state.prices[market] || chartPrice;

    const won = direction === "BUY"
      ? exitPrice > entryPrice
      : exitPrice < entryPrice;

    if (won) {
      trade.result = "WON";
      trade.profit = stake * 0.8;
      state.demoBalance += stake + trade.profit;
    } else {
      trade.result = "LOST";
      trade.profit = 0;
    }

    trade.exitPrice = exitPrice;

    state.trades.unshift(trade);
    state.trades = state.trades.slice(0, 100);

    saveTrades();
    saveBalance();

    state.busy = false;
    $("buyBtn").disabled = false;
    $("sellBtn").disabled = false;

    $("tradeMessage").textContent = won
      ? `Trade WON! Profit: ${money(trade.profit)}`
      : `Trade LOST. Stake: ${money(stake)}`;

    renderHistory();
    renderHistory("fullHistoryList");

  }, 10000);
}

// MODE

function setMode(mode) {
  state.mode = mode === "real" ? "real" : "demo";

  $("demoModeBtn")?.classList.toggle("selected", state.mode === "demo");
  $("realModeBtn")?.classList.toggle("selected", state.mode === "real");

  renderBalance();
}

// CHAT

function renderChat() {
  const container = $("chatMessages");
  if (!container) return;

  if (!state.chatMessages.length) {
    container.innerHTML = '<p class="empty-state">No messages yet.</p>';
    return;
  }

  container.innerHTML = state.chatMessages.map(message => `
    <div class="chat-message">
      <p>${escapeHTML(message.text)}</p>
      <small>${new Date(message.time).toLocaleString()}</small>
    </div>
  `).join("");

  container.scrollTop = container.scrollHeight;
}

function sendChatMessage() {
  const input = $("chatInput");
  if (!input) return;

  const message = input.value.trim();
  if (!message) return;

  state.chatMessages.push({
    text: message,
    time: new Date().toISOString()
  });

  localStorage.setItem(
    "qp_chat_messages",
    JSON.stringify(state.chatMessages)
  );

  input.value = "";
  renderChat();
}

// EVENT LISTENERS

$("loginBtn")?.addEventListener("click", () => showAuth("login"));
$("registerBtn")?.addEventListener("click", () => showAuth("register"));

$("loginTab")?.addEventListener("click", () => setAuthMode("login"));
$("registerTab")?.addEventListener("click", () => setAuthMode("register"));

$("switchAuth")?.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "register" : "login");
});

$("authClose")?.addEventListener("click", hideAuth);

$("logoutBtn")?.addEventListener("click", logout);
$("drawerLogout")?.addEventListener("click", logout);

$("accountBtn")?.addEventListener("click", openDrawer);
$("drawerClose")?.addEventListener("click", closeDrawer);
$("drawerBackdrop")?.addEventListener("click", closeDrawer);

// Drawer navigation buttons

document.querySelectorAll(".drawer-links button[data-target]").forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.target);
  });
});

// Bottom navigation

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.target);
  });
});

// Account modes

$("demoModeBtn")?.addEventListener("click", () => setMode("demo"));
$("realModeBtn")?.addEventListener("click", () => setMode("real"));

// Trading buttons

$("buyBtn")?.addEventListener("click", () => placeTrade("BUY"));
$("sellBtn")?.addEventListener("click", () => placeTrade("SELL"));

// Market selection

$("marketSelect")?.addEventListener("change", () => {
  initializeChart();
  updatePrice();
});

// Stake input

$("stakeInput")?.addEventListener("input", updateStakeDisplay);

// Stake increase/decrease

$("stakeMinus")?.addEventListener("click", () => changeStake(-10));
$("stakePlus")?.addEventListener("click", () => changeStake(10));

// Minimum and maximum stake

$("stakeMin")?.addEventListener("click", () => {
  if ($("stakeInput")) $("stakeInput").v
