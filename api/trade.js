
const { createClient } = require("@supabase/supabase-js");
const calculateBitcoinPayout = require("./lib/bitcoinPayout");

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

    if (!["demo", "real"].includes(accountType)) {
      return res.status(400).json({
        error: "Invalid account type"
      });
    }

    if (!["buy", "sell"].includes(direction)) {
      return res.status(400).json({
        error: "Invalid trade direction"
      });
    }

    if (market !== "BTCUSD") {
      return res.status(400).json({
        error: "Invalid market"
      });
    }

    const amount = Number(stake);

    if (!Number.isFinite(amount) || amount < 10 || amount > 50000) {
      return res.status(400).json({
        error: "Invalid stake"
      });
    }

    const payoutData = await calculateBitcoinPayout();
    const payoutPercent = payoutData.payoutPercent;

    const priceResponse = await fetch(
      "https://api.coinbase.com/v2/prices/BTC-USD/spot",
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!priceResponse.ok) {
      throw new Error("Bitcoin price provider unavailable");
    }

    const priceData = await priceResponse.json();
    const entryPrice = Number(priceData.data?.amount);

    if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
      throw new Error("Invalid Bitcoin price");
    }

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceKey,
      { auth: { persistSession: false } }
    );

    let tradeId;
    let error;

    if (accountType === "demo") {
      const result = await supabaseAdmin.rpc(
        "place_quickpesa_trade",
        {
          p_user_id: userData.user.id,
          p_account_type: "demo",
          p_market: market,
          p_direction: direction,
          p_stake: amount,
          p_entry_price: entryPrice,
          p_payout_percent: payoutPercent
        }
      );

      tradeId = result.data;
      error = result.error;

    } else {
      const result = await supabaseAdmin.rpc(
        "place_quickpesa_real_trade",
        {
          p_user_id: userData.user.id,
          p_market: market,
          p_direction: direction,
          p_stake: amount,
          p_entry_price: entryPrice,
          p_payout_percent: payoutPercent
        }
      );

      tradeId = result.data;
      error = result.error;
    }

    if (error) {
      console.error("Trade database error:", error);
      return res.status(400).json({
        error: error.message
      });
    }

    return res.status(201).json({
      success: true,
      tradeId,
      accountType,
      market: "BTCUSD",
      direction,
      stake: amount,
      entryPrice,
      duration: 10,
      message: "Trade created"
    });

  } catch (error) {
    console.error("QuickPesa trade error:", error);

    return res.status(500).json({
      error: "Unable to create trade"
    });
  }
};
