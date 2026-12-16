
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const response = await fetch(
      "https://api.gold-api.com/price/XAU",
      {
        method: "GET",
        headers: {
          accept: "application/json"
        },
        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: "Gold price provider failed",
        status: response.status
      });
    }

    const price = Number(result.price);

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(502).json({
        error: "Invalid Gold price response",
        response: result
      });
    }

    return res.status(200).json({
      market: "Gold",
      price: price,
      currency: result.currency || "USD",
      updatedAt: result.updatedAt || null
    });

  } catch (error) {
    return res.status(502).json({
      error: "Unable to fetch Gold price"
    });
  }
};
