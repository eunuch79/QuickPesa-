
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const response = await fetch(
      "https://api.coinbase.com/v2/prices/BTC-USD/spot",
      {
        method: "GET",
        headers: {
          accept: "application/json"
        },
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!response.ok) {
      return res.status(502).json({
        error: "Bitcoin price provider failed",
        status: response.status
      });
    }

    const result = await response.json();
    const price = Number(result.data?.amount);

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(502).json({
        error: "Invalid Bitcoin price response"
      });
    }

    return res.status(200).json({
      market: "BTCUSD",
      price,
      currency: result.data.currency || "USD",
      updatedAt: new Date().toISOString()
    });

  } catch (error) {
    console.error("Bitcoin price error:", error);

    return res.status(502).json({
      error: "Unable to fetch Bitcoin price"
    });
  }
};
