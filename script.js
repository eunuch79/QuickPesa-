
// CHART

const chartConfig = {
  width: 600,
  height: 360,
  candleCount: 24,
  spacing: 25,
  candleWidth: 16,
  candles: [],
  currentPrice: 180,
  ticks: 0
};

function createCandle(open) {
  const movement = (Math.random() - 0.5) * 12;
  const close = Math.max(35, Math.min(325, open + movement));

  const wickTop = 2 + Math.random() * 7;
  const wickBottom = 2 + Math.random() * 7;

  return {
    open,
    close,
    high: Math.max(15, Math.min(open, close) - wickTop),
    low: Math.min(345, Math.max(open, close) + wickBottom),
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
  chartConfig.ticks = 0;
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

  // Draw candles
  chartConfig.candles.forEach((candle, index) => {
    const x = 5 + index * chartConfig.spacing;

    const color = candle.close >= candle.open
      ? "#08b981"
      : "#ef4444";

    const top = Math.min(candle.open, candle.close);
    const bodyHeight = Math.max(
      4,
      Math.abs(candle.close - candle.open)
    );

    const center = x + chartConfig.candleWidth / 2;

    markup += `
      <line
        x1="${center}"
        y1="${candle.high}"
        x2="${center}"
        y2="${candle.low}"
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

// Continuously move the active candle
function animateChart() {
  if (!chartConfig.candles.length) {
    initializeChart();
  }

  const candles = chartConfig.candles;
  const current = candles[candles.length - 1];

  // Small continuous price movements
  const movement = (Math.random() - 0.5) * 7;

  chartConfig.currentPrice = Math.max(
    35,
    Math.min(325, chartConfig.currentPrice + movement)
  );

  current.close = chartConfig.currentPrice;
  current.age++;

  // Keep wicks short and natural
  const upperWick = 2 + Math.random() * 7;
  const lowerWick = 2 + Math.random() * 7;

  current.high = Math.max(
    15,
    Math.min(
      current.high,
      Math.min(current.open, current.close) - upperWick
    )
  );

  current.low = Math.min(
    345,
    Math.max(
      current.low,
      Math.max(current.open, current.close) + lowerWick
    )
  );

  chartConfig.ticks++;

  // Form a new candle after several updates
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

  // Small simulated market price movements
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
