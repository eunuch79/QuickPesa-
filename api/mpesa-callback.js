
const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const {
      SUPABASE_URL,
      SUPABASE_SECRET_KEY,
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_PASSKEY,
      MPESA_SHORTCODE
    } = process.env;

    if (
      !SUPABASE_URL ||
      !SUPABASE_SECRET_KEY ||
      !MPESA_CONSUMER_KEY ||
      !MPESA_CONSUMER_SECRET ||
      !MPESA_PASSKEY ||
      !MPESA_SHORTCODE
    ) {
      throw new Error("Server configuration is incomplete");
    }

    const callback = req.body?.Body?.stkCallback;

    if (!callback) {
      return res.status(400).json({
        error: "Invalid M-Pesa callback"
      });
    }

    const checkoutID = callback.CheckoutRequestID;
    const resultCode = Number(callback.ResultCode);

    if (!checkoutID) {
      return res.status(400).json({
        error: "Missing CheckoutRequestID"
      });
    }

    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SECRET_KEY,
      {
        auth: { persistSession: false }
      }
    );

    const { data: transaction, error: findError } =
      await admin
        .from("real_transactions")
        .select("*")
        .eq("checkout_request_id", checkoutID)
        .maybeSingle();

    if (findError) throw findError;

    if (!transaction) {
      throw new Error("Transaction not found");
    }

    // Prevent duplicate callback processing.
    if (transaction.status !== "pending") {
      return res.status(200).json({
        ResultCode: 0,
        ResultDesc: "Transaction already processed"
      });
    }

    if (transaction.transaction_type !== "deposit") {
      throw new Error("Invalid transaction type");
    }

    // Handle unsuccessful payments.
    if (resultCode !== 0) {
      const { error } = await admin
        .from("real_transactions")
        .update({ status: "failed" })
        .eq("id", transaction.id)
        .eq("status", "pending");

      if (error) throw error;

      return res.status(200).json({
        ResultCode: 0,
        ResultDesc: "Payment failed"
      });
    }

    // Read successful payment metadata.
    const items =
      callback.CallbackMetadata?.Item || [];

    const getMetadata = (name) =>
      items.find(item => item.Name === name)?.Value;

    const amount = Number(getMetadata("Amount"));
    const receipt = getMetadata("MpesaReceiptNumber");
    const phone = getMetadata("PhoneNumber");

    if (
      !Number.isFinite(amount) ||
      amount !== Number(transaction.amount) ||
      !receipt ||
      !phone
    ) {
      throw new Error("Payment metadata validation failed");
    }

    // Verify payment directly with Safaricom.
    const authResponse = await fetch(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(
              MPESA_CONSUMER_KEY + ":" + MPESA_CONSUMER_SECRET
            ).toString("base64")
        }
      }
    );

    const authData = await authResponse.json();

    if (!authResponse.ok || !authData.access_token) {
      throw new Error("M-Pesa authentication failed");
    }

    const timestamp = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).format(new Date()).replace(/\D/g, "");

    const password = Buffer.from(
      MPESA_SHORTCODE + MPESA_PASSKEY + timestamp
    ).toString("base64");

    const queryResponse = await fetch(
      "https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + authData.access_token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          BusinessShortCode: MPESA_SHORTCODE,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutID
        })
      }
    );

    const queryData = await queryResponse.json();

    if (
      !queryResponse.ok ||
      String(queryData.ResultCode) !== "0"
    ) {
      throw new Error(
        "Safaricom payment verification unsuccessful"
      );
    }

    // Credit the wallet using the existing database function.
    const { data: creditResult, error: creditError } =
      await admin.rpc("credit_quickpesa_deposit", {
        p_transaction_id: transaction.id,
        p_receipt: String(receipt),
        p_paid_phone: String(phone)
      });

    if (creditError) {
      throw creditError;
    }

    console.log("QuickPesa deposit completed:", {
      reference: transaction.reference,
      receipt,
      amount
    });

    return res.status(200).json({
      ResultCode: 0,
      ResultDesc: "Payment processed successfully",
      data: creditResult
    });

  } catch (error) {
    console.error("M-Pesa callback error:", error);

    return res.status(500).json({
      error: "Callback processing failed"
    });
  }
};
