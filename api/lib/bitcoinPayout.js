
module.exports = async function calculateBitcoinPayout() {
  const end = Math.floor(Date.now() / 1000);
  const start = end - (30 * 60);

  const url =
    `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start=${start}&end=${end}`;

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "QuickPesa"
    },
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) {
    throw new Error("Bitcoin volatility data unavailable");
  }

  const candles = await response.json();

  if (!Array.isArray(candles)) {
    throw new Error("Invalid Bitcoin candle response");
  }

  const ordered = candles
    .filter(c =>
      Array.isArray(c) &&
      Number.isFinite(Number(c[0])) &&
      Number.isFinite(Number(c[4])) &&
      Number(c[4]) > 0
    )
    .sort((a, b) => Number(a[0]) - Number(b[0]));

  if (ordered.length < 10) {
    throw new Error("Insufficient valid Bitcoin prices");
  }

  let totalMovement = 0;
  let count = 0;

  for (let i = 1; i < ordered.length; i++) {
    const previous = Number(ordered[i - 1][4]);
    const current = Number(ordered[i][4]);

    totalMovement +=
      Math.abs((current - previous) / previous) * 100;

    count++;
  }

  if (count === 0) {
    throw new Error("Unable to calculate Bitcoin volatility");
  }

  const volatility = totalMovement / count;

  const rawPayout = 300 - (volatility * 500);

  const payoutPercent = Math.max(
    100,
    Math.min(300, Math.round(rawPayout))
  );

  return {
    market: "BTCUSD",
    volatility: Number(volatility.toFixed(6)),
    payoutPercent
  };
};
