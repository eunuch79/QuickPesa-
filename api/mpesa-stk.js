
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const {
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY,
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_PASSKEY,
      MPESA_SHORTCODE
    } = process.env;

    if (
      !SUPABASE_URL ||
      !SUPABASE_PUBLISHABLE_KEY ||
      !SUPABASE_SECRET_KEY ||
      !MPESA_CONSUMER_KEY ||
      !MPESA_CONSUMER_SECRET ||
      !MPESA_PASSKEY ||
      !MPESA_SHORTCODE
    ) {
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

    const authClient = createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false } }
    );

    const { data: userData, error: authError } =
      await authClient.auth.getUser(authHeader.slice(7));

    if (authError || !userData.user) {
      return res.status(401).json({
        error: "Invalid session"
      });
    }

    const { phone, amount } = req.body || {};

    if (
      typeof phone !== "string" ||
      !/^254[17]\d{8}$/.test(phone)
    ) {
      return res.status(400).json({
        error: "Enter a valid phone number in 2547XXXXXXXX format"
      });
    }

    const depositAmount = Number(amount);

    if (
      !Number.isInteger(depositAmount) ||
      depositAmount < 10 ||
      depositAmount > 150000
    ) {
      return res.status(400).json({
        error: "Deposit must be between KSh 10 and KSh 150,000"
      });
    }

    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SECRET_KEY,
      { auth: { persistSession: false } }
    );

    const reference = "QP" + crypto.randomBytes(6).toString("hex").toUpperCase();

    const { error: insertError } = await admin
      .from("real_transactions")
      .insert({
        user_id: userData.user.id,
        transaction_type: "deposit",
        amount: depositAmount,
        status: "pending",
        reference
      });

    if (insertError) {
      throw insertError;
    }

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
      throw new Error("Unable to authenticate with M-Pesa");
    }

    const timestamp = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, "")
      .slice(0, 14);

    const password = Buffer.from(
      MPESA_SHORTCODE + MPESA_PASSKEY + timestamp
    ).toString("base64");

    const stkResponse = await fetch(
      "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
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
          TransactionType: "CustomerPayBillOnline",
          Amount: depositAmount,
          PartyA: phone,
          PartyB: MPESA_SHORTCODE,
          PhoneNumber: phone,
          CallBackURL: process.env.MPESA_CALLBACK_URL,
          AccountReference: reference,
          TransactionDesc: "QuickPesa deposit"
        })
      }
    );

    const stkData = await stkResponse.json();
    if (stkData.ResponseCode === "0" && stkData.CheckoutRequestID) {
  const { error: saveError } = await admin
    .from("real_transactions")
    .update({
      checkout_request_id: stkData.CheckoutRequestID
    })
    .eq("reference", reference);

  if (saveError) {
    console.error("Checkout ID save failed:", saveError);
    throw saveError;
  }
    }

    if (!stkResponse.ok || stkData.ResponseCode !== "0") {
      await admin
        .from("real_transactions")
        .update({ status: "failed" })
        .eq("reference", reference);

      return res.status(400).json({
        error: stkData.errorMessage || stkData.ResponseDescription ||
          "M-Pesa request failed"
      });
    }

    const { error: updateError } = await admin
      .from("real_transactions")
      .update({
        reference: reference
      })
      .eq("reference", reference);

    if (updateError) {
      throw updateError;
    }

    return res.status(200).json({
      success: true,
      message: "STK Push sent. Check your phone.",
      reference,
      checkoutRequestID: stkData.CheckoutRequestID
    });

  } catch (error) {
    console.error("M-Pesa STK error:", error);

    return res.status(500).json({
      error: "Unable to start M-Pesa deposit"
    });
  }
};
