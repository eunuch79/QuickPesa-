
const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const url = process.env.SUPABASE_URL;
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !publishableKey || !secretKey) {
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

    const authClient = createClient(url, publishableKey);

    const { data: userData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session"
      });
    }

    const admin = createClient(url, secretKey);

    const { data: wallets, error } = await admin
  .from("wallets")
  .select("account_type, balance")
  .eq("user_id", userData.user.id);

if (error) throw error;

const { data: realWallet, error: realError } = await admin
  .from("real_wallets")
  .select("balance")
  .eq("user_id", userData.user.id)
  .maybeSingle();

if (realError) throw realError;

const demo = wallets.find(w => w.account_type === "demo");

   return res.status(200).json({
  success: true,
  demoBalance: Number(demo?.balance || 0),
  realBalance: Number(realWallet?.balance || 0)
}); 

  } catch (error) {
    console.error("Wallet API error:", error);

    return res.status(500).json({
      error: "Unable to retrieve wallets"
    });
  }
};
