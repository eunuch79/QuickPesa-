
const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const {
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY
    } = process.env;

    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY) {
      return res.status(500).json({
        error: "Server configuration incomplete"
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
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false } }
    );

    const { data: userData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session"
      });
    }

    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SECRET_KEY,
      { auth: { persistSession: false } }
    );

    const { data, error } = await admin
      .from("real_transactions")
      .select("id, transaction_type, amount, status, reference, mpesa_receipt, created_at")
      .eq("user_id", userData.user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      transactions: data || []
    });

  } catch (error) {
    console.error("History API error:", error);

    return res.status(500).json({
      error: "Unable to retrieve transaction history"
    });
  }
};
