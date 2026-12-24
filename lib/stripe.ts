import Stripe from "stripe";

// サーバー専用。STRIPE_SECRET_KEY は、Vercel の環境変数に設定します。
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY が設定されていません");
  return new Stripe(key);
}
