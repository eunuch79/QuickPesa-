
const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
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

    const authClient = createClient(
      supabaseUrl,
      supabaseKey,
      { auth: { persistSession: false } }
    );

    const { data: userData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session"
      });
    }

    const { tradeId } = req.body || {};

    if (
      typeof tradeId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tradeId)
    ) {
      return res.status(400).json({
        error: "Invalid trade ID"
      });
    }

    const admin = createClient(
      supabaseUrl,
      serviceKey,
      { auth: { persistSession: false } }
    );

    const { data: trade, error: tradeError } = await admin
      .from("trades")
      .select("id, user_id, account_type, market, result, created_at")
      .eq("id", tradeId)
      .eq("user_id", userData.user.id)
      .single();

    if (tradeError || !trade) {
      return res.status(404).json({
        error: "Trade not found"
      });
    }

    if (!["demo", "real"].includes(trade.account_type)) {
      return res.status(400).json({
        error: "Invalid trade account"
      });
    }

    if (trade.market !== "BTCUSD") {
      return res.status(400).json({
        error: "Invalid trade market"
      });
    }

    if (trade.result !== "pending") {
      return res.status(409).json({
        error: "Trade already settled"
      });
    }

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
      throw new Error("Bitcoin price provider failed");
    }

    const priceData = await response.json();
    const exitPrice = Number(priceData.data?.amount);

    if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
      throw new Error("Invalid Bitcoin exit price");
    }

    const functionName =
      trade.account_type === "demo"
        ? "settle_quickpesa_trade"
        : "settle_quickpesa_real_trade";

    const { data, error } = await admin.rpc(
      functionName,
      {
        p_trade_id: tradeId,
        p_exit_price: exitPrice
      }
    );

    if (error) {
      console.error("Settlement database error:", error);

      return res.status(400).json({
        error: error.message
      });
    }

    return res.status(200).json({
      success: true,
      settlement: data,
      tradeId,
      accountType: trade.account_type
    });

  } catch (error) {
    console.error("QuickPesa settlement error:", error);

    return res.status(500).json({
      error: "Unable to settle trade"
    });
  }
};
