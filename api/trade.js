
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

    if (!["demo", "real"].includes(accountType)) {
      return res.status(400).json({
        error: "Invalid account type"
      });
    }

    if (accountType === "real") {
      return res.status(403).json({
        error: "Real-money trading is not enabled"
      });
    }

    if (!["buy", "sell"].includes(direction)) {
      return res.status(400).json({
        error: "Invalid trade direction"
      });
    }

    if (
      typeof market !== "string" ||
      !market.trim() ||
      market.length > 40
    ) {
      return res.status(400).json({
        error: "Invalid market"
      });
    }

    const amount = Number(stake);

    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      return res.status(400).json({
        error: "Invalid stake"
      });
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
        p_market: market.trim(),
        p_direction: direction,
        p_stake: amount
      }
    );

    if (error) {
      return res.status(400).json({
        error: error.message
      });
    }

    return res.status(201).json({
      success: true,
      tradeId,
      duration: 10,
      payout: 80,
      message: "Demo trade created"
    });

  } catch (error) {
    console.error("QuickPesa trade error:", error);

    return res.status(500).json({
      error: "Internal server error"
    });
  }
};
