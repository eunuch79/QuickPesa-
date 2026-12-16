
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const token = process.env.ITICK_TOKEN;

  if (!token) {
    return res.status(500).json({
      error: "Market data token is not configured"
    });
  }

  try {
    const response = await fetch(
      "https://api.itick.org/forex/quote?region=GB&code=XAUUSD",
      {
        method: "GET",
        headers: {
          accept: "application/json",
          token: token
        },
        signal: AbortSignal.timeout(10000)
      }
    );

    const result = await response.json();

   if (!response.ok || result.code !== 0 || !result.data) {
  return res.status(502).json({
    error: "iTick request failed",
    httpStatus: response.status,
    itickCode: result.code,
    itickMessage: result.msg,
    response: result
  });
    } 

    const price = Number(result.data.ld);

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(502).json({
        error: "Invalid market price"
      });
    }

    return res.status(200).json({
      market: "Gold",
      price: price,
      timestamp: result.data.t
    });

  } catch (error) {
    return res.status(502).json({
      error: "Market data request failed"
    });
  }
};
