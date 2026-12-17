
const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
    const serviceKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseKey || !serviceKey) {
      return res.status(500).json({
        error: "Server configuration is incomplete"
      });
    }

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required"
      });
    }

    const token = authHeader.slice(7);

    const supabaseAuth = createClient(
      supabaseUrl,
      supabaseKey,
      { auth: { persistSession: false } }
    );

    const { data: userData, error: authError } =
      await supabaseAuth.auth.getUser(token);

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session"
      });
    }

    const { accountType, market, direction, stake } = req.body || {};

    if (accountType !== "demo") {
      return res.status(403).json({
        error: "Real-money trading is not enabled"
      });
    }

    if (!["buy", "sell"].includes(direction)) {
      return res.status(400).json({
        error: "Invalid trade direction"
      });
    }

    if (market !== "XAUUSD") {
      return res.status(400).json({
        error: "Invalid market"
      });
    }

    const amount = Number(stake);

    if (
      !Number.isFinite(amount) ||
      amount < 10 ||
      amount > 50000
    ) {
      return res.status(400).json({
        error: "Invalid stake"
      });
    }

    // Fetch the Gold entry price on the server.
    const priceResponse = await fetch(
      "https://api.gold-api.com/price/XAU",
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!priceResponse.ok) {
      throw new Error("Gold price provider unavailable");
    }

    const priceData = await priceResponse.json();
    const entryPrice = Number(priceData.price);

    if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
      throw new Error("Invalid Gold price");
    }

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceKey,
      { auth: { persistSession: false } }
    );

    const { data: tradeId, error } = await supabaseAdmin.rpc(
      "place_quickpesa_trade",
      {
        p_user_id: userData.user.id,
        p_account_type: accountType,
        p_market: market,
        p_direction: direction,
        p_stake: amount,
        p_entry_price: entryPrice
      }
    );

    if (error) {
      console.error("Trade database error:", error);

      return res.status(400).json({
        error: error.message
      });
    }

    return res.status(201).json({
      success: true,
      tradeId,
      market: "Gold",
      entryPrice,
      duration: 10,
      payout: 80,
      message: "Demo trade created"
    });

  } catch (error) {
    console.error("QuickPesa trade error:", error);

    return res.status(500).json({
      error: "Unable to create trade"
    });
  }
};
