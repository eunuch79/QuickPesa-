// ============================================
// QUICKPESA - COMPLETE SCRIPT.JS
// Supabase authentication
// DEMO trading simulation only
// ============================================

const SUPABASE_URL = "https://gwyoenaevdpkckcnrztm.supabase.co";
const SUPABASE_KEY = "sb_publishable_h6hn_x6z8vZglDVWoPhmRw_qeZrUFfQ";

if (!window.supabase) {
  throw new Error("Supabase library did not load. Check the CDN script in index.html.");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);

// ============================================
// STORAGE
// ============================================

function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

const storedBalance = localStorage.getItem("qp_demo_balance");
const savedBalance = storedBalance === null ? 10000 : Number(storedBalance);

const state = {
  mode: "demo",
  page: "trade",
  user: null,
  realBalance: 0,
  walletLoading: false,

  demoBalance: Number.isFinite(savedBalance) && savedBalance >= 0
    ? savedBalance
    : 10000,

  prices: {
    "XAUUSD": 0
  },

  trades: loadJSON("qp_demo_trades", []),
  chatMessages: loadJSON("qp_chat_messages", []),
  busy: false
};

if (!Array.isArray(state.trades)) state.trades = [];
if (!Array.isArray(state.chatMessages)) state.chatMessages = [];

let authMode = "login";
let chartCandles = [];
let chartPrice = 0;
let chartMarket = "XAUUSD";
let candleTimer = null;

// ============================================
// GENERAL HELPERS
// ============================================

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

function getPriceDecimals(market) {
  return market.includes("JPY") ? 3 : 5;
}

function formatPrice(value, market = chartMarket) {
  return Number(value).toFixed(getPriceDecimals(market));
}

// ============================================
// AUTHENTICATION
// ============================================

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
  authMode = mode === "register" ? "register" : "login";

  const registering = authMode === "register";

  if ($("authTitle")) {
    $("authTitle").textContent = registering
      ? "Create your account"
      : "Welcome back";
  }

  if ($("authDescription")) {
    $("authDescription").textContent = registering
      ? "Create your QuickPesa account"
      : "Sign in to your QuickPesa account";
  }

  if ($("authSubmit")) {
    $("authSubmit").textContent = registering
      ? "Create Account"
      : "Login";
  }

  ["usernameField", "phoneField", "referralField"].forEach(id => {
    $(id)?.classList.toggle("hidden", !registering);
  });

  if ($("username")) {
    $("username").required = registering;
  }

  $("loginTab")?.classList.toggle("selected", !registering);
  $("registerTab")?.classList.toggle("selected", registering);

  const switchText = $("switchAuthText");

  if (switchText?.firstChild?.nodeType === Node.TEXT_NODE) {
    switchText.firstChild.textContent = registering
      ? "Already have an account? "
      : "Don't have an account? ";
  }

  if ($("switchAuth")) {
    $("switchAuth").textContent = registering ? "Sign in" : "Register";
  }

  if ($("password")) {
    $("password").autocomplete = registering
      ? "new-password"
      : "current-password";
  }

  $("authForm")?.reset();
  setAuthMessage("");
}

function syncAccountUI() {
  const loggedIn = !!state.user;

  $("guestActions")?.classList.toggle("hidden", loggedIn);
  $("userActions")?.classList.toggle("hidden", !loggedIn);

  const name = state.user?.user_metadata?.username ||
    state.user?.email?.split("@")[0] ||
    "Guest";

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
    $("balanceLabel").textContent = demo
      ? "DEMO BALANCE"
      : "REAL BALANCE";
  }

  if ($("balance")) {
    $("balance").textContent = demo
      ? money(state.demoBalance)
      : state.walletLoading
        ? "Loading..."
        : money(state.realBalance);
  }

  if ($("drawerBalance")) {
    $("drawerBalance").textContent = demo
      ? money(state.demoBalance)
      : state.walletLoading
        ? "Loading..."
        : money(state.realBalance);
  }

  if ($("tradeModeLabel")) {
    $("tradeModeLabel").textContent = demo ? "DEMO" : "REAL";
    $("tradeModeLabel").classList.toggle("real-pill", !demo);
  }

  if ($("buyBtn")) $("buyBtn").disabled = state.busy;
  if ($("sellBtn")) $("sellBtn").disabled = state.busy;

  if ($("tradeMessage") && !state.busy) {
    $("tradeMessage").textContent = demo
      ? "Choose BUY or SELL to place a 10-second demo trade."
      : "REAL trading enabled. Choose BUY or SELL.";
  }
}


async function loadRealWallet() {
  if (!state.user) {
    state.realBalance = 0;
    renderBalance();
    return;
  }

  state.walletLoading = true;
  renderBalance();

  try {
    const { data, error } = await db
      .from("real_wallets")
      .select("balance")
      .eq("user_id", state.user.id)
      .single();

    if (error) throw error;

    state.realBalance = Number(data.balance) || 0;

  } catch (error) {
    console.error("REAL wallet error:", error);
    state.realBalance = 0;

    if ($("tradeMessage")) {
      $("tradeMessage").textContent =
        "Could not load REAL wallet.";
    }

  } finally {
    state.walletLoading = false;
    renderBalance();
  }
}

async function afterLogin(user, showWelcome = false) {
  state.user = user;

  syncAccountUI();
 await loadRealWallet(); 
  hideAuth();

  if (showWelcome && $("welcomeModal")) {
    if ($("welcomeTitle")) {
      const name = user.user_metadata?.username ||
        user.email?.split("@")[0] ||
        "Trader";

      $("welcomeTitle").textContent = `Welcome, ${name}!`;
    }

    $("welcomeModal").classList.remove("hidden");
  }
}

async function checkSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error("Session error:", error.message);
    return;
  }

  state.user = data.session?.user || null;
  syncAccountUI();
 await loadRealWallet(); 
}

async function handleAuthSubmit(event) {
  event.preventDefault();

  const email = $("email")?.value.trim().toLowerCase();
  const password = $("password")?.value || "";
  const username = $("username")?.value.trim() || "";
  const phone = $("phone")?.value.trim() || "";
  const referral = $("referral")?.value.trim() || "";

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
  if (!submit) return;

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
          "Account created, but email confirmation is still enabled in Supabase. Disable confirmation to allow direct login."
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

      await afterLogin(data.user);
    }

  } catch (error) {
    setAuthMessage(error.message || "Authentication failed.");

  } finally {
    submit.disabled = false;
    submit.textContent = authMode === "register"
      ? "Create Account"
      : "Login";
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    state.user = null;
    syncAccountUI();
  }

  if (event === "SIGNED_IN" && session) {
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

// ============================================
// NAVIGATION
// ============================================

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

  closeDrawer();

if (page === "history") renderHistory("fullHistoryList");
if (page === "chat") renderChat();
  if (page === "chat") renderChat();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openDrawer() {
  $("accountDrawer")?.classList.add("open");
  $("drawerBackdrop")?.classList.add("show");
}

function closeDrawer() {
  $("accountDrawer")?.classList.remove("open");
  $("drawerBackdrop")?.classList.remove("show");
}

// ============================================
// TRADE HISTORY
// ============================================

function saveTrades() {
  localStorage.setItem("qp_demo_trades", JSON.stringify(state.trades));
}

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

  element.innerHTML = rows.map(trade => {
    const won = trade.result === "WON";

    return `
      <div class="history-row">
        <div>
          <strong>${escapeHTML(trade.direction)} · ${escapeHTML(trade.market)}</strong>
          <small>${new Date(trade.time).toLocaleString()} · ${money(trade.stake)}</small>
        </div>
        <strong class="${won ? "result-win" : "result-loss"}">
          ${won ? "+" : "−"}${money(won ? trade.profit : trade.stake)}
        </strong>
      </div>
    `;
  }).join("");
}


async function renderRealHistory(containerId = "fullHistoryList") {
  const element = $(containerId);
  if (!element) return;

  if (!state.user) {
    element.innerHTML =
      '<p class="empty-state">Please log in to view REAL transactions.</p>';
    return;
  }

  element.innerHTML =
    '<p class="empty-state">Loading REAL history...</p>';

  try {
    const { data, error } = await db.auth.getSession();
    const token = data.session?.access_token;

    if (error || !token) {
      throw new Error("Please log in again.");
    }

    const response = await fetch("/api/history", {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || "Could not load history.");
    }

    const transactions = result.transactions || [];
    const trades = result.trades || [];

    const history = [
      ...transactions.map(item => ({
        kind: "transaction",
        date: item.created_at,
        data: item
      })),
      ...trades.map(item => ({
        kind: "trade",
        date: item.created_at,
        data: item
      }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    if (!history.length) {
      element.innerHTML =
        '<p class="empty-state">No REAL transactions or trades yet.</p>';
      return;
    }

    element.innerHTML = history.map(item => {
      if (item.kind === "transaction") {
        const transaction = item.data;
        const status = String(transaction.status || "pending").toUpperCase();
        const completed = status === "COMPLETED";
        const amount = money(transaction.amount);

        const type = String(transaction.transaction_type || "transaction")
          .replace(/_/g, " ")
          .toUpperCase();

        return `
          <div class="history-row">
            <div>
              <strong>M-PESA · ${escapeHTML(type)}</strong>
              <small>
                ${new Date(transaction.created_at).toLocaleString()}
                · ${escapeHTML(status)}
                ${transaction.mpesa_receipt
                  ? " · " + escapeHTML(transaction.mpesa_receipt)
                  : ""}
              </small>
            </div>
            <strong class="${completed ? "result-win" : "result-loss"}">
              ${completed ? "+" : ""}${amount}
            </strong>
          </div>
        `;
      }

      const trade = item.data;
      const resultStatus = String(trade.result || "pending").toUpperCase();
      const won = resultStatus === "WON";
      const pending = resultStatus === "PENDING";

      const amount = won
        ? Number(trade.profit || 0)
        : Number(trade.stake || 0);

      return `
        <div class="history-row">
          <div>
            <strong>
              ${escapeHTML(String(trade.direction || "").toUpperCase())}
              · ${escapeHTML(trade.market || "")}
            </strong>
            <small>
              ${new Date(trade.created_at).toLocaleString()}
              · ${escapeHTML(resultStatus)}
              · Stake: ${money(trade.stake)}
            </small>
          </div>
          <strong class="${won ? "result-win" : "result-loss"}">
            ${pending ? "PENDING" : (won ? "+" : "−") + money(amount)}
          </strong>
        </div>
      `;
    }).join("");

  } catch (error) {
    console.error("REAL history error:", error);
    element.innerHTML =
      `<p class="empty-state">${escapeHTML(error.message)}</p>`;
  }
}


// ============================================
// CANDLESTICK CHART
// ============================================

function createCandle(open) {
  const volatility = Math.max(Math.abs(open) * 0.0002, 0.00001);
  const change = (Math.random() - 0.48) * volatility;
  const close = open + change;

  return {
    open,
    close,
    high: Math.max(open, close) + Math.random() * volatility * 0.2,
    low: Math.min(open, close) - Math.random() * volatility * 0.2
  };
}

function initializeChart() {
  chartMarket = "XAUUSD";

  chartCandles = [];

  chartPrice = state.prices[chartMarket] || 0;

  drawChart();
  updatePrice();

  if (candleTimer) clearInterval(candleTimer);

  candleTimer = setInterval(moveCandles, 1000);
}
function drawChart() {
  const svg = $("priceChart");
  if (!svg || !chartCandles.length) return;

  const width = 600;
  const height = 360;
  const top = 18;
  const bottom = 330;

  const candleWidth = 13;
  const gap = 5;
  const step = candleWidth + gap;

  const values = chartCandles.flatMap(candle => [
    candle.high,
    candle.low
  ]);

  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const range = Math.max(
    highest - lowest,
    Math.abs(highest) * 0.0001
  );

  const padding = range * 0.12;
  const maxPrice = highest + padding;
  const minPrice = lowest - padding;

  const y = value => bottom -
    ((value - minPrice) / (maxPrice - minPrice)) *
    (bottom - top);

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
    const bodyHeight = Math.max(Math.abs(closeY - openY), 4);

    html += `
      <line x1="${x + candleWidth / 2}" y1="${highY}"
        x2="${x + candleWidth / 2}" y2="${lowY}"
        stroke="${color}" stroke-width="2"/>

      <rect x="${x}" y="${bodyY}" width="${candleWidth}"
        height="${bodyHeight}" fill="${color}" rx="1"/>
    `;
  });

  const last = chartCandles[chartCandles.length - 1];
  const currentY = y(last.close);

  html += `
    <line x1="0" y1="${currentY}" x2="${width}" y2="${currentY}"
      stroke="#3978ff" stroke-width="1" stroke-dasharray="5 4"/>
    <text x="590" y="${Math.max(13, currentY - 6)}"
      text-anchor="end" fill="#3978ff" font-size="11">
      ${formatPrice(last.close)}
    </text>
  `;

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = html;
}


function moveCandles() {
  // Random candle movement disabled.
  // Gold prices now come from /api/price.
}


function updatePrice() {
  if ($("currentPrice")) {
    $("currentPrice").textContent = formatPrice(chartPrice);
  }

  if ($("selectedMarket")) {
    $("selectedMarket").textContent = "Gold";
  }

  if ($("summaryPrice")) {
    $("summaryPrice").textContent = formatPrice(chartPrice);
  }

  if ($("marketChange")) {
    $("marketChange").textContent = "Live market";
  }
}
// ============================================
// STAKE CONTROLS
// ============================================

function updateStakeDisplay() {
  const input = $("stakeInput");
  if (!input) return;

  const stake = Number(input.value);

  if ($("summaryStake")) {
    $("summaryStake").textContent = money(
      Number.isFinite(stake) ? stake : 0
    );
  }

  document.querySelectorAll("[data-amount]").forEach(button => {
    button.classList.toggle(
      "chosen",
      Number(button.dataset.amount) === stake
    );
  });
}

function changeStake(amount) {
  const input = $("stakeInput");
  if (!input) return;

  const current = Number(input.value) || 10;

  input.value = Math.min(
    50000,
    Math.max(10, current + amount)
  );

  updateStakeDisplay();
}

// ============================================
// DEMO TRADING
// ============================================

function saveBalance() {
  localStorage.setItem(
    "qp_demo_balance",
    String(state.demoBalance)
  );

  renderBalance();
}


async function placeTrade(direction) {
  if (state.mode !== "demo") {
    if ($("tradeMessage")) {
      $("tradeMessage").textContent =
        "Real trading is not connected.";
    }
    return;
  }

  if (state.busy) return;

  const stake = Number($("stakeInput")?.value);

  if (!Number.isFinite(stake) || stake < 10 || stake > 50000) {
    $("tradeMessage").textContent =
      "Enter a stake between KSh 10 and KSh 50,000.";
    return;
  }

  if (stake > state.demoBalance) {
    $("tradeMessage").textContent =
      "Insufficient demo balance.";
    return;
  }

  const { data: sessionData, error: sessionError } =
    await db.auth.getSession();

  const token = sessionData.session?.access_token;

  if (sessionError || !token) {
    $("tradeMessage").textContent =
      "Please log in before trading.";
    return;
  }

  state.busy = true;
  renderBalance();

  const market = "XAUUSD";
  const tradeDirection = direction.toLowerCase();

  try {
    const createResponse = await fetch("/api/trade", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        accountType: "demo",
        market,
        direction: tradeDirection,
        stake
      })
    });

    const created = await createResponse.json();

    if (!createResponse.ok || !created.tradeId) {
      throw new Error(created.error || "Could not place trade.");
    }

    state.demoBalance -= stake;
    saveBalance();

    const trade = {
      direction: direction.toUpperCase(),
      market: "Gold",
      stake,
      entryPrice: Number(created.entryPrice),
      result: "PENDING",
      profit: 0,
      time: new Date().toISOString()
    };

    let remaining = 10;

    $("tradeMessage").textContent =
      `${direction} trade placed. ${remaining} seconds remaining...`;

    const countdown = setInterval(() => {
      remaining--;

      if (remaining > 0 && $("tradeMessage")) {
        $("tradeMessage").textContent =
          `${direction} trade placed. ${remaining} seconds remaining...`;
      }
    }, 1000);

    await new Promise(resolve => setTimeout(resolve, 10000));

    clearInterval(countdown);

    const settleResponse = await fetch("/api/settle", {
      method: "POST",
      headers: {

async function placeTrade(direction) {
  if (state.busy) return;

  const accountType = state.mode;
  const stake = Number($("stakeInput")?.value);

  if (!Number.isFinite(stake) || stake < 10 || stake > 50000) {
    $("tradeMessage").textContent =
      "Enter a stake between KSh 10 and KSh 50,000.";
    return;
  }

  if (accountType === "demo" && stake > state.demoBalance) {
    $("tradeMessage").textContent = "Insufficient demo balance.";
    return;
  }

  if (accountType === "real" && stake > state.realBalance) {
    $("tradeMessage").textContent = "Insufficient REAL balance.";
    return;
  }

  const { data: sessionData, error: sessionError } =
    await db.auth.getSession();

  const token = sessionData.session?.access_token;

  if (sessionError || !token) {
    $("tradeMessage").textContent =
      "Please log in before trading.";
    return;
  }

  state.busy = true;
  renderBalance();

  const market = "XAUUSD";
  const tradeDirection = direction.toLowerCase();

  try {
    const createResponse = await fetch("/api/trade", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        accountType,
        market,
        direction: tradeDirection,
        stake
      })
    });

    const created = await createResponse.json();

    if (!createResponse.ok || !created.tradeId) {
      throw new Error(created.error || "Could not place trade.");
    }

    if (accountType === "demo") {
      state.demoBalance -= stake;
      saveBalance();
    } else {
      await loadRealWallet();
    }

    const trade = {
      direction: direction.toUpperCase(),
      market: "Gold",
      stake,
      entryPrice: Number(created.entryPrice),
      result: "PENDING",
      profit: 0,
      time: new Date().toISOString()
    };

    let remaining = 10;

    $("tradeMessage").textContent =
      `${direction} trade placed. ${remaining} seconds remaining...`;

    const countdown = setInterval(() => {
      remaining--;

      if (remaining > 0 && $("tradeMessage")) {
        $("tradeMessage").textContent =
          `${direction} trade placed. ${remaining} seconds remaining...`;
      }
    }, 1000);

    await new Promise(resolve => setTimeout(resolve, 10000));

    clearInterval(countdown);

    const settleResponse = await fetch("/api/settle", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        tradeId: created.tradeId
      })
    });

    const settled = await settleResponse.json();

    if (!settleResponse.ok || !settled.success) {
      throw new Error(settled.error || "Trade settlement failed.");
    }

    const won = settled.result === "won";

    trade.result = won ? "WON" : "LOST";
    trade.entryPrice = Number(settled.entryPrice);
    trade.exitPrice = Number(settled.exitPrice);
    trade.profit = Number(settled.profit || 0);

    if (accountType === "demo") {
      if (won) {
        state.demoBalance += Number(settled.return || 0);
      }

      state.trades.unshift(trade);
      state.trades = state.trades.slice(0, 100);

      saveTrades();
      saveBalance();

      renderHistory();
      renderHistory("fullHistoryList");
    } else {
      await loadRealWallet();

      if (typeof renderRealHistory === "function") {
        await renderRealHistory();
      }
    }

    $("tradeMessage").textContent = won
      ? `Trade WON! Profit: ${money(trade.profit)}`
      : `Trade LOST. Stake: ${money(stake)}`;

  } catch (error) {
    console.error("QuickPesa trade error:", error);

    $("tradeMessage").textContent =
      error.message || "Trade failed. Please try again.";

  } finally {
    state.busy = false;
    renderBalance();
  }
}



// ============================================
// DEMO / REAL MODE
// ============================================


function setMode(mode) {
  state.mode = mode === "real" ? "real" : "demo";

  $("demoModeBtn")?.classList.toggle(
    "selected",
    state.mode === "demo"
  );

  $("realModeBtn")?.classList.toggle(
    "selected",
    state.mode === "real"
  );

  renderBalance();

  if (state.page === "history") {
    if (state.mode === "real") {
      renderRealHistory("fullHistoryList");
    } else {
      renderHistory("fullHistoryList");
    }
  }
}


// ============================================
// MPESA DEPOSIT
// ============================================

async function handleDepositSubmit(event) {
  event.preventDefault();

  const phone = $("depositPhone")?.value.trim();
  const amount = Number($("depositAmount")?.value);
  const button = $("depositSubmit");
  const message = $("depositMessage");

  if (!/^254[17]\d{8}$/.test(phone)) {
    message.textContent = "Enter phone number in 2547XXXXXXXX format.";
    return;
  }

  if (!Number.isInteger(amount) || amount < 10 || amount > 150000) {
    message.textContent = "Enter an amount between KSh 10 and KSh 150,000.";
    return;
  }

  if (!state.user) {
    message.textContent = "Please log in before depositing.";
    return;
  }

  button.disabled = true;
  button.textContent = "PLEASE WAIT...";
  message.textContent = "Connecting to M-Pesa...";

  try {
    const { data, error } = await db.auth.getSession();
    const token = data.session?.access_token;

    if (error || !token) {
      throw new Error("Your session has expired. Please log in again.");
    }

    const response = await fetch("/api/mpesa-stk", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ phone, amount })
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || "Could not start M-Pesa payment.");
    }

    message.style.color = "#08b981";
    message.textContent =
      "STK Push sent. Check your phone and enter your M-Pesa PIN. Your wallet will update after payment confirmation.";

    $("depositForm").reset();

  } catch (error) {
    message.style.color = "#ef727c";
    message.textContent = error.message || "Deposit failed. Please try again.";

  } finally {
    button.disabled = false;
    button.textContent = "DEPOSIT WITH MPESA";
  }
}

// ============================================
// CHAT
// ============================================

function renderChat() {
  const container = $("chatMessages");
  if (!container) return;

  if (!state.chatMessages.length) {
    container.innerHTML =
      '<p class="empty-state">No messages yet.</p>';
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



// ============================================
// EVENT LISTENERS
// ============================================

// LOGIN AND REGISTRATION
$("loginBtn")?.addEventListener("click", () => showAuth("login"));
$("registerBtn")?.addEventListener("click", () => showAuth("register"));
$("authClose")?.addEventListener("click", hideAuth);

$("loginTab")?.addEventListener("click", () => setAuthMode("login"));
$("registerTab")?.addEventListener("click", () => setAuthMode("register"));

$("switchAuth")?.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "register" : "login");
});

$("authForm")?.addEventListener("submit", handleAuthSubmit);
$("depositForm")?.addEventListener("submit", handleDepositSubmit);
$("authOverlay")?.addEventListener("click", event => {
  if (event.target === $("authOverlay")) hideAuth();
});

// DEMO AND REAL MODE
$("demoModeBtn")?.addEventListener("click", () => setMode("demo"));
$("realModeBtn")?.addEventListener("click", () => setMode("real"));

// MARKET SELECTION
$("marketSelect")?.addEventListener("change", initializeChart);

// BUY AND SELL
$("buyBtn")?.addEventListener("click", () => placeTrade("BUY"));
$("sellBtn")?.addEventListener("click", () => placeTrade("SELL"));

// STAKE CONTROLS
$("stakeMinus")?.addEventListener("click", () => changeStake(-10));
$("stakePlus")?.addEventListener("click", () => changeStake(10));
$("stakeInput")?.addEventListener("input", updateStakeDisplay);

document.querySelectorAll("[data-amount]").forEach(button => {
  button.addEventListener("click", () => {
    $("stakeInput").value = button.dataset.amount;
    updateStakeDisplay();
  });
});

$("stakeMax")?.addEventListener("click", () => {
  const maximum = Math.min(50000, Math.floor(state.demoBalance / 10) * 10);
  $("stakeInput").value = Math.max(10, maximum);
  updateStakeDisplay();
});

$("stakeMin")?.addEventListener("click", () => {
  $("stakeInput").value = 10;
  updateStakeDisplay();
});

// ACCOUNT DRAWER
$("accountBtn")?.addEventListener("click", openDrawer);
$("drawerClose")?.addEventListener("click", closeDrawer);
$("drawerBackdrop")?.addEventListener("click", closeDrawer);

// LOGOUT
$("logoutBtn")?.addEventListener("click", logout);
$("drawerLogout")?.addEventListener("click", logout);

// BOTTOM NAVIGATION
document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.target);
  });
});

// CHAT
$("chatSend")?.addEventListener("click", sendChatMessage);

$("chatInput")?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendChatMessage();
  }
});

// WELCOME MODAL
function closeWelcome() {
  $("welcomeModal")?.classList.add("hidden");
}

$("welcomeClose")?.addEventListener("click", closeWelcome);
$("welcomeContinue")?.addEventListener("click", closeWelcome);

// KEYBOARD CONTROLS
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    hideAuth();
    closeDrawer();
    closeWelcome();
  }
});

// ============================================
// APP INITIALIZATION
// ============================================

function initializeApp() {
  updateStakeDisplay();
  renderHistory();
  renderHistory("fullHistoryList");
  renderChat();

  setMode("demo");
  syncAccountUI();
  initializeChart();

  checkSession().catch(error => {
    console.error("Could not restore session:", error);
  });
}

initializeApp();

async function fetchGoldPrice() {
  try {
    const response = await fetch("/api/price");

    if (!response.ok) {
      throw new Error("Gold price request failed");
    }

    const result = await response.json();
    const price = Number(result.price);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Invalid Gold price");
    }

    chartPrice = price;
state.prices["XAUUSD"] = price;

    updatePrice();

  } catch (error) {
    console.error("Gold price error:", error);
  }
}

fetchGoldPrice();
setInterval(fetchGoldPrice, 1000);
