import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const CHECKOUT_URL = "https://api.stripe.com/v1/checkout/sessions";
const DEFAULT_AMOUNT = 1999;

function jsonError(error, status = 500) {
  return NextResponse.json({ error }, { status });
}

function getSafeAmount(value) {
  const amount = Number(value);
  return Number.isInteger(amount) && amount > 0 ? amount : DEFAULT_AMOUNT;
}

async function readRequestBody(request) {
  return request.json().catch(() => ({}));
}

function buildCheckoutBody({ amount, orderId, origin }) {
  return new URLSearchParams({
    mode: "payment",
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/?checkout=cancel`,
    client_reference_id: orderId,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(amount),
    "line_items[0][price_data][product_data][name]": "Pedido de prueba",
  });
}

async function updateOrderStatus(orderId, status) {
  return supabaseAdmin.from("orders").update({ status }).eq("id", orderId);
}

async function createPendingOrder(amount) {
  return supabaseAdmin
    .from("orders")
    .insert({ amount, status: "checkout_pending" })
    .select("id")
    .single();
}

async function createStripeSession({ checkoutBody, stripeSecretKey }) {
  try {
    const response = await fetch(CHECKOUT_URL, {
      body: checkoutBody,
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      method: "POST",
    });

    return {
      data: await response.json().catch(() => ({})),
      response,
    };
  } catch (error) {
    console.error("Stripe checkout request failed:", error);
    return { error };
  }
}

export async function POST(request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeSecretKey) {
    return jsonError("Missing STRIPE_SECRET_KEY.");
  }

  const body = await readRequestBody(request);
  const amount = getSafeAmount(body.amount);
  const origin = request.headers.get("origin") ?? "http://localhost:3000";
  const { data: order, error: orderError } = await createPendingOrder(amount);

  if (orderError) {
    return jsonError(`No se pudo guardar el pedido en Supabase: ${orderError.message}`);
  }

  // The Stripe secret key stays inside this server route and is never sent back.
  const checkout = await createStripeSession({
    checkoutBody: buildCheckoutBody({ amount, orderId: order.id, origin }),
    stripeSecretKey,
  });

  if (checkout.error) {
    await updateOrderStatus(order.id, "checkout_failed");
    return jsonError(
      "No se pudo conectar con Stripe. Revisa la red local o los certificados TLS de Node.",
      502,
    );
  }

  if (!checkout.response.ok || !checkout.data.url) {
    await updateOrderStatus(order.id, "checkout_failed");
    return jsonError(checkout.data.error?.message ?? "Stripe checkout failed.", 502);
  }

  const { error: updateError } = await updateOrderStatus(order.id, "checkout_created");

  if (updateError) {
    return jsonError("Checkout was created, but the order status could not be updated.");
  }

  return NextResponse.json({
    orderId: order.id,
    url: checkout.data.url,
  });
}
