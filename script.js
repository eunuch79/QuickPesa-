
// QUICKPESA - DEMO TRADING SYSTEM

const balanceElement = document.getElementById("balance");
const priceElement = document.getElementById("marketPrice");
const changeElement = document.getElementById("marketChange");

const stakeInput = document.getElementById("stake");
const durationSelect = document.getElementById("duration");

const buyButton = document.getElementById("buyBtn");
const sellButton = document.getElementById("sellBtn");

const tradeMessage = document.getElementById("tradeMessage");
const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");

const chartLine = document.getElementById("chartLine");
const chartArea = document.getElementById("chartArea");
const toast = document.getElementById("toast");


// DEMO SETTINGS

let balance = 10000;
let currentPrice = 1.08450;
let startingPrice = currentPrice;
let previousPrice = currentPrice;

let priceHistory = [];
let tradeHistory = [];
let activeTrade = false;

const PAYOUT_RATE = 0.80;


// FORMAT CURRENCY

function formatMoney(amount) {
    return amount.toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// UPDATE BALANCE

function updateBalance() {
    balanceElement.textContent = formatMoney(balance);
}


// UPDATE MARKET PRICE

function updatePrice() {
    priceElement.textContent = currentPrice.toFixed(5);

    const difference = currentPrice - startingPrice;
    const percentage = (difference / startingPrice) * 100;

    changeElement.textContent =
        (percentage >= 0 ? "+" : "") +
        percentage.toFixed(3) + "%";

    changeElement.style.color =
        percentage >= 0 ? "#16865A" : "#D94343";
}


// SIMULATED PRICE MOVEMENT

function generatePrice() {

    const movement = (Math.random() - 0.5) * 0.00030;

    previousPrice = currentPrice;

    currentPrice = Math.max(
        0.5,
        currentPrice + movement
    );

    priceHistory.push(currentPrice);

    if (priceHistory.length > 40) {
        priceHistory.shift();
    }

    updatePrice();
    drawChart();
}


// DRAW SIMULATED CHART

function drawChart() {

    if (priceHistory.length < 2) return;

    const min = Math.min(...priceHistory);
    const max = Math.max(...priceHistory);

    const range = max - min || 0.00001;

    const points = priceHistory.map((price, index) => {

        const x = (index / (priceHistory.length - 1)) * 600;

        const y = 190 - ((price - min) / range) * 160;

        return `${x},${y}`;
    });

    const linePath = "M" + points.join(" L");

    const areaPath =
        linePath + " L600,220 L0,220 Z";

    chartLine.setAttribute("d", linePath);
    chartArea.setAttribute("d", areaPath);
}


// INITIAL CHART DATA

for (let i = 0; i < 20; i++) {

    currentPrice += (Math.random() - 0.5) * 0.00020;

    priceHistory.push(currentPrice);
}

startingPrice = currentPrice;

updateBalance();
updatePrice();
drawChart();


// QUICK AMOUNT BUTTONS

document.querySelectorAll("[data-amount]").forEach(button => {

    button.addEventListener("click", () => {

        stakeInput.value = button.dataset.amount;

    });

});


// SHOW NOTIFICATION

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

    if (![30, 60, 120, 300].includes(duration)) {
        showToast("Select a valid duration.");
        return;
    }


    // DEDUCT DEMO STAKE

    balance -= stake;

    updateBalance();


    // RECORD STARTING PRICE

    const trade = {
        direction: direction,
        stake: stake,
        startPrice: currentPrice,
        duration: duration,
        startTime: Date.now()
    };

    activeTrade = true;

    buyButton.disabled = true;
    sellButton.disabled = true;

    const endTime = Date.now() + duration * 1000;

    tradeMessage.textContent =
        direction + " demo trade started at " +
        trade.startPrice.toFixed(5);


    // COUNTDOWN

    const countdown = setInterval(() => {

        const remaining = Math.max(
            0,
            Math.ceil((endTime - Date.now()) / 1000)
        );

        tradeMessage.textContent =
            direction + " trade running · " +
            remaining + " seconds remaining";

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

            returnedAmount = trade.stake * (1 + PAYOUT_RATE);

            balance += returnedAmount;

        } else {

            result = "LOSS";

        }

    }


    updateBalance();


    // SAVE HISTORY

    const record = {
        direction: trade.direction,
        stake: trade.stake,
        startPrice: trade.startPrice,
        endingPrice: endingPrice,
        result: result,
        returnedAmount: returnedAmount,
        time: new Date().toLocaleTimeString()
    };

    tradeHistory.unshift(record);

    renderHistory();


    // DISPLAY RESULT

    if (result === "WIN") {

        tradeMessage.textContent =
            "Demo WIN! Returned KSh " +
            formatMoney(returnedAmount);

        showToast("Demo trade won!");

    } else if (result === "LOSS") {

        tradeMessage.textContent =
            "Demo LOSS. The virtual stake was lost.";

        showToast("Demo trade lost.");

    } else {

        tradeMessage.textContent =
            "Demo TIE. Your virtual stake was returned.";

        showToast("Demo trade ended in a tie.");

    }


    activeTrade = false;

    buyButton.disabled = false;
    sellButton.disabled = false;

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

        details.textContent =
            "KSh " + formatMoney(trade.stake);


        const result = document.createElement("div");

        result.className = "history-result";

        result.textContent = trade.result;


        const time = document.createElement("small");

        time.textContent =
            trade.time +
            " · " +
            trade.startPrice.toFixed(5) +
            " → " +
            trade.endingPrice.toFixed(5);

        result.appendChild(time);

        item.appendChild(side);
        item.appendChild(details);
        item.appendChild(result);

        historyList.appendChild(item);

    });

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

document.querySelectorAll(".timeframe button").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".timeframe button")
            .forEach(item => item.classList.remove("selected"));

        button.classList.add("selected");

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


// UPDATE SIMULATED MARKET EVERY SECOND

setInterval(generatePrice, 1000);
          
