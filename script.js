
// QUICKPESA - DEMO TRADING SYSTEM
// SIMULATED MARKETS AND JAPANESE CANDLESTICKS

const balanceElement = document.getElementById("balance");
const priceElement = document.getElementById("marketPrice");
const changeElement = document.getElementById("marketChange");

const stakeInput = document.getElementById("stake");
const durationSelect = document.getElementById("duration");
const marketSelect = document.getElementById("marketSelect");
const marketSubtitle = document.getElementById("marketSubtitle");

const buyButton = document.getElementById("buyBtn");
const sellButton = document.getElementById("sellBtn");

const tradeMessage = document.getElementById("tradeMessage");
const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");

const chart = document.getElementById("priceChart");
const toast = document.getElementById("toast");

const gridLabels = [
    document.getElementById("grid1"),
    document.getElementById("grid2"),
    document.getElementById("grid3"),
    document.getElementById("grid4")
];


// MARKET SETTINGS

const markets = {
    "EUR/USD": {
        name: "Euro / US Dollar",
        price: 1.08450,
        volatility: 0.00020,
        decimals: 5
    },

    "GBP/USD": {
        name: "British Pound / US Dollar",
        price: 1.27100,
        volatility: 0.00025,
        decimals: 5
    },

    "USD/JPY": {
        name: "US Dollar / Japanese Yen",
        price: 149.500,
        volatility: 0.035,
        decimals: 3
    },

    "AUD/USD": {
        name: "Australian Dollar / US Dollar",
        price: 0.65400,
        volatility: 0.00015,
        decimals: 5
    },

    "USD/CHF": {
        name: "US Dollar / Swiss Franc",
        price: 0.88200,
        volatility: 0.00015,
        decimals: 5
    },

    "EUR/GBP": {
        name: "Euro / British Pound",
        price: 0.85600,
        volatility: 0.00012,
        decimals: 5
    }
};


// INITIAL SETTINGS

let balance = 10000;

let selectedMarket = "EUR/USD";

let currentPrice = markets[selectedMarket].price;
let startingPrice = currentPrice;

let candles = [];
let tradeHistory = [];

let activeTrade = false;

let timeframe = 1;

const PAYOUT_RATE = 0.80;


// FORMAT CURRENCY

function formatMoney(amount) {
    return amount.toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// PRICE FORMAT

function formatPrice(price) {
    return price.toFixed(markets[selectedMarket].decimals);
}


// UPDATE BALANCE

function updateBalance() {
    balanceElement.textContent = formatMoney(balance);
}


// UPDATE MARKET PRICE

function updatePrice() {

    priceElement.textContent = formatPrice(currentPrice);

    const difference = currentPrice - startingPrice;

    const percentage =
        (difference / startingPrice) * 100;

    changeElement.textContent =
        (percentage >= 0 ? "+" : "") +
        percentage.toFixed(3) + "%";

    changeElement.style.color =
        percentage >= 0 ? "#16865A" : "#D94343";
}


// CREATE INITIAL CANDLES

function initializeCandles() {

    candles = [];

    let price = currentPrice;

    for (let i = 0; i < 30; i++) {

        const movement =
            (Math.random() - 0.5) *
            markets[selectedMarket].volatility * 2;

        const open = price;

        const close = Math.max(0.00001, open + movement);

        const high = Math.max(open, close) +
            Math.random() * markets[selectedMarket].volatility;

        const low = Math.min(open, close) -
            Math.random() * markets[selectedMarket].volatility;

        candles.push({
            open: open,
            high: high,
            low: Math.max(0.00001, low),
            close: close
        });

        price = close;
    }

    currentPrice = price;
    startingPrice = price;

    updatePrice();
    drawCandles();
}


// DRAW JAPANESE CANDLESTICKS

function drawCandles() {

    if (!candles.length) return;

    const visible = candles.slice(-30);

    const allPrices = [];

    visible.forEach(candle => {
        allPrices.push(
            candle.open,
            candle.high,
            candle.low,
            candle.close
        );
    });

    const min = Math.min(...allPrices);
    const max = Math.max(...allPrices);

    const padding = (max - min) * 0.12 || 0.00001;

    const chartMin = min - padding;
    const chartMax = max + padding;

    const range = chartMax - chartMin;

    const chartHeight = 200;

    function getY(price) {
        return 10 + ((chartMax - price) / range) * chartHeight;
    }

    // PRICE GRID LABELS

    const labelValues = [
        chartMax,
        chartMax - range / 3,
        chartMax - (range * 2) / 3,
        chartMin
    ];

    gridLabels.forEach((label, index) => {
        label.textContent =
            labelValues[index].toFixed(
                markets[selectedMarket].decimals
            );
    });

    chart.innerHTML = "";

    const svgNS = "http://www.w3.org/2000/svg";

    const candleWidth = 12;
    const spacing = 20;

    visible.forEach((candle, index) => {

        const x = index * spacing + 8;

        const isBullish = candle.close >= candle.open;

        const color = isBullish ? "#16865A" : "#D94343";

        const highY = getY(candle.high);
        const lowY = getY(candle.low);

        const openY = getY(candle.open);
        const closeY = getY(candle.close);

        // WICK

        const wick = document.createElementNS(svgNS, "line");

        wick.setAttribute("x1", x + candleWidth / 2);
        wick.setAttribute("x2", x + candleWidth / 2);
        wick.setAttribute("y1", highY);
        wick.setAttribute("y2", lowY);
        wick.setAttribute("stroke", color);
        wick.setAttribute("stroke-width", "2");

        chart.appendChild(wick);

        // CANDLE BODY

        const body = document.createElementNS(svgNS, "rect");

        body.setAttribute("x", x);
        body.setAttribute("y", Math.min(openY, closeY));

        body.setAttribute("width", candleWidth);

        body.setAttribute(
            "height",
            Math.max(2, Math.abs(closeY - openY))
        );

        body.setAttribute("fill", color);
        body.setAttribute("rx", "1");

        chart.appendChild(body);

    });
}


// GENERATE SIMULATED MARKET MOVEMENT

function generatePrice() {

    const settings = markets[selectedMarket];

    const movement =
        (Math.random() - 0.5) *
        settings.volatility * 2;

    const newPrice = Math.max(
        0.00001,
        currentPrice + movement
    );

    // UPDATE CURRENT CANDLE

    let candle = candles[candles.length - 1];

    candle.high = Math.max(candle.high, newPrice);
    candle.low = Math.min(candle.low, newPrice);
    candle.close = newPrice;

    currentPrice = newPrice;

    updatePrice();
    drawCandles();

}


// ADD NEW CANDLE

function createNewCandle() {

    candles.push({
        open: currentPrice,
        high: currentPrice,
        low: currentPrice,
        close: currentPrice
    });

    if (candles.length > 100) {
        candles.shift();
    }

    drawCandles();
}


// MARKET SELECTOR

marketSelect.addEventListener("change", () => {

    if (activeTrade) {

        marketSelect.value = selectedMarket;

        showToast("Finish your current trade first.");

        return;
    }

    selectedMarket = marketSelect.value;

    const settings = markets[selectedMarket];

    currentPrice = settings.price;

    startingPrice = currentPrice;

    marketSubtitle.textContent = settings.name;

    initializeCandles();

    updatePrice();

    showToast("Market changed to " + selectedMarket);

});


// QUICK AMOUNT BUTTONS

document.querySelectorAll("[data-amount]").forEach(button => {

    button.addEventListener("click", () => {

        stakeInput.value = button.dataset.amount;

    });

});


// NOTIFICATIONS

function showToast(message) {

    toast.textContent = message;

    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);

}


// START DEMO TRADE

function placeTrade(direction) {

    if (activeTrade) {

        showToast("Please wait for your current trade to finish.");

        return;
    }

    const stake = Number(stakeInput.value);

    const duration = Number(durationSelect.value);

    if (!Number.isFinite(stake) || stake <= 0) {

        showToast("Enter a valid investment amount.");

        return;
    }

    if (stake > balance) {

        showToast("Insufficient demo balance.");

        return;
    }

    if (stake > 10000) {

        showToast("Maximum demo investment is KSh 10,000.");

        return;
    }

    if (![30, 60, 120, 300].includes(duration)) {

        showToast("Select a valid duration.");

        return;
    }

    // DEDUCT STAKE

    balance -= stake;

    updateBalance();

    // RECORD TRADE

    const trade = {
        direction: direction,
        market: selectedMarket,
        stake: stake,
        startPrice: currentPrice,
        duration: duration,
        startTime: Date.now()
    };

    activeTrade = true;

    buyButton.disabled = true;
    sellButton.disabled = true;

    marketSelect.disabled = true;

    const endTime = Date.now() + duration * 1000;

    tradeMessage.textContent =
        direction + " " +
        trade.market +
        " demo trade started at " +
        formatPrice(trade.startPrice);

    // COUNTDOWN

    const countdown = setInterval(() => {

        const remaining = Math.max(
            0,
            Math.ceil((endTime - Date.now()) / 1000)
        );

        tradeMessage.textContent =
            direction + " " +
            trade.market +
            " running · " +
            remaining +
            " seconds remaining";

        if (remaining <= 0) {

            clearInterval(countdown);

            finishTrade(trade);

        }

    }, 250);

}


// FINISH DEMO TRADE

function finishTrade(trade) {

    const endingPrice = currentPrice;

    let result;
    let returnedAmount = 0;

    if (endingPrice === trade.startPrice) {

        result = "TIE";

        returnedAmount = trade.stake;

        balance += returnedAmount;

    } else {

        const won =
            trade.direction === "BUY"
                ? endingPrice > trade.startPrice
                : endingPrice < trade.startPrice;

        if (won) {

            result = "WIN";

            returnedAmount =
                trade.stake * (1 + PAYOUT_RATE);

            balance += returnedAmount;

        } else {

            result = "LOSS";

        }

    }

    updateBalance();

    // CALCULATE PROFIT OR LOSS

    const profitLoss =
        returnedAmount - trade.stake;

    // SAVE HISTORY

    const record = {
        direction: trade.direction,
        market: trade.market,
        stake: trade.stake,
        startPrice: trade.startPrice,
        endingPrice: endingPrice,
        result: result,
        returnedAmount: returnedAmount,
        profitLoss: profitLoss,
        time: new Date().toLocaleTimeString()
    };

    tradeHistory.unshift(record);

    renderHistory();

    // DISPLAY RESULT

    if (result === "WIN") {

        tradeMessage.textContent =
            "DEMO WIN! Profit: KSh " +
            formatMoney(profitLoss);

        showToast("Demo trade won!");

    } else if (result === "LOSS") {

        tradeMessage.textContent =
            "DEMO LOSS. Lost KSh " +
            formatMoney(trade.stake);

        showToast("Demo trade lost.");

    } else {

        tradeMessage.textContent =
            "DEMO TIE. Your stake was returned.";

        showToast("Demo trade ended in a tie.");

    }

    activeTrade = false;

    buyButton.disabled = false;
    sellButton.disabled = false;

    marketSelect.disabled = false;

}


// TRADE HISTORY

function renderHistory() {

    historyCount.textContent = tradeHistory.length;

    historyList.innerHTML = "";

    if (tradeHistory.length === 0) {

        historyList.innerHTML = `
            <div class="empty-history">
                <div class="empty-icon">↗</div>
                <p>No demo trades yet</p>
                <span>Your trading history will appear here.</span>
            </div>
        `;

        return;
    }

    tradeHistory.forEach(trade => {

        const item = document.createElement("div");

        item.className = "history-item";

        const side = document.createElement("div");

        side.className =
            "history-side " + trade.direction.toLowerCase();

        side.textContent = trade.direction;

        const details = document.createElement("div");

        details.className = "history-details";

        const market = document.createElement("strong");

        market.textContent = trade.market;

        const stake = document.createElement("small");

        stake.textContent =
            "Stake: KSh " + formatMoney(trade.stake);

        const prices = document.createElement("small");

        prices.textContent =
            formatPriceForMarket(trade.startPrice, trade.market) +
            " → " +
            formatPriceForMarket(trade.endingPrice, trade.market);

        details.appendChild(market);
        details.appendChild(stake);
        details.appendChild(prices);

        const result = document.createElement("div");

        result.className =
            "history-result " + trade.result.toLowerCase();

        result.textContent = trade.result;

        const profit = document.createElement("small");

        profit.textContent =
            (trade.profitLoss >= 0 ? "+" : "-") +
            " KSh " +
            formatMoney(Math.abs(trade.profitLoss));

        result.appendChild(profit);

        item.appendChild(side);
        item.appendChild(details);
        item.appendChild(result);

        historyList.appendChild(item);

    });

}


// FORMAT HISTORICAL MARKET PRICE

function formatPriceForMarket(price, market) {

    return price.toFixed(markets[market].decimals);

}


// BUY BUTTON

buyButton.addEventListener("click", () => {

    placeTrade("BUY");

});


// SELL BUTTON

sellButton.addEventListener("click", () => {

    placeTrade("SELL");

});


// TIMEFRAME BUTTONS

document.querySelectorAll("[data-timeframe]").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll("[data-timeframe]")
            .forEach(item => item.classList.remove("selected"));

        button.classList.add("selected");

        timeframe = Number(button.dataset.timeframe);

        showToast("Chart timeframe: " + button.textContent);

    });

});


// BOTTOM NAVIGATION

document.querySelectorAll(".nav-item").forEach(item => {

    item.addEventListener("click", () => {

        document.querySelectorAll(".nav-item")
            .forEach(nav => nav.classList.remove("selected"));

        item.classList.add("selected");

    });

});


// INITIALIZE

marketSubtitle.textContent = markets[selectedMarket].name;

updateBalance();

initializeCandles();

renderHistory();


// UPDATE PRICE EVERY SECOND

setInterval(generatePrice, 1000);


// CREATE A NEW CANDLE EVERY 5 SECONDS

setInterval(createNewCandle, 5000);
                          
