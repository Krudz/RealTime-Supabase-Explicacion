"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

const ORDER_COLUMNS = "id,status,amount,created_at";
const CHECKOUT_AMOUNT = 1999;

const amountFormatter = new Intl.NumberFormat("es-ES", {
  currency: "EUR",
  style: "currency",
});

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "short",
  timeStyle: "short",
});

function formatAmount(amount = 0) {
  return amountFormatter.format(amount / 100);
}

function sortOrders(orders) {
  return [...orders].sort(
    (left, right) => new Date(right.created_at) - new Date(left.created_at),
  );
}

function applyRealtimeChange(orders, { eventType, new: newOrder, old: oldOrder }) {
  if (eventType === "DELETE") {
    return orders.filter((order) => order.id !== oldOrder.id);
  }

  const nextOrders = orders.some((order) => order.id === newOrder.id)
    ? orders.map((order) => (order.id === newOrder.id ? newOrder : order))
    : [newOrder, ...orders];

  return sortOrders(nextOrders);
}

async function readJson(response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: "La API no devolvio una respuesta JSON valida." };
  }
}

function useOrdersRealtime() {
  const [orders, setOrders] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [realtimeStatus, setRealtimeStatus] = useState("CONNECTING");

  useEffect(() => {
    let isMounted = true;

    async function loadOrders() {
      const { data, error } = await supabaseBrowser
        .from("orders")
        .select(ORDER_COLUMNS)
        .order("created_at", { ascending: false });

      if (!isMounted) {
        return;
      }

      setErrorMessage(error?.message ?? "");
      setOrders(error ? [] : data ?? []);
      setIsLoading(false);
    }

    loadOrders();

    // Realtime sends one payload per INSERT, UPDATE or DELETE on public.orders.
    const channel = supabaseBrowser
      .channel("public:orders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => setOrders((orders) => applyRealtimeChange(orders, payload)),
      )
      .subscribe((status) => isMounted && setRealtimeStatus(status));

    return () => {
      isMounted = false;
      supabaseBrowser.removeChannel(channel);
    };
  }, []);

  return {
    errorMessage,
    isLoading,
    orders,
    realtimeStatus,
    setErrorMessage,
  };
}

export function OrdersRealtime() {
  const { errorMessage, isLoading, orders, realtimeStatus, setErrorMessage } =
    useOrdersRealtime();
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);

  async function createCheckout() {
    setCheckoutUrl("");
    setErrorMessage("");
    setIsCheckoutLoading(true);

    try {
      const response = await fetch("/api/stripe/checkout", {
        body: JSON.stringify({ amount: CHECKOUT_AMOUNT }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = await readJson(response);

      if (!response.ok) {
        throw new Error(payload.error ?? "No se pudo crear la sesion de Stripe.");
      }

      setCheckoutUrl(payload.url);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsCheckoutLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-stone-50 text-zinc-950">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <Header realtimeStatus={realtimeStatus} />

        {errorMessage ? <Alert>{errorMessage}</Alert> : null}

        <section className="grid gap-5 lg:grid-cols-[1fr_20rem]">
          <OrdersTable isLoading={isLoading} orders={orders} />
          <CheckoutPanel
            checkoutUrl={checkoutUrl}
            isLoading={isCheckoutLoading}
            onCreateCheckout={createCheckout}
          />
        </section>
      </div>
    </main>
  );
}

function Header({ realtimeStatus }) {
  return (
    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-teal-700">
          Supabase Realtime + Stripe test
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-zinc-950">Pedidos</h1>
      </div>
      <span className="border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700">
        Realtime: {realtimeStatus}
      </span>
    </header>
  );
}

function Alert({ children }) {
  return (
    <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {children}
    </div>
  );
}

function OrdersTable({ isLoading, orders }) {
  return (
    <div className="border border-zinc-200 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200 p-4">
        <h2 className="text-lg font-semibold">Orders</h2>
        <span className="text-sm text-zinc-500">
          {isLoading ? "Cargando" : `${orders.length} filas`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-semibold">ID</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Amount</th>
              <th className="px-4 py-3 font-semibold">Created</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}

            {!isLoading && orders.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-zinc-500" colSpan="4">
                  No hay pedidos todavia.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OrderRow({ order }) {
  return (
    <tr className="border-t border-zinc-200">
      <td className="max-w-[16rem] truncate px-4 py-3 font-mono text-xs text-zinc-600">
        {order.id}
      </td>
      <td className="px-4 py-3">
        <span className="bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-700">
          {order.status}
        </span>
      </td>
      <td className="px-4 py-3 font-medium">{formatAmount(order.amount)}</td>
      <td className="px-4 py-3 text-zinc-600">
        {dateFormatter.format(new Date(order.created_at))}
      </td>
    </tr>
  );
}

function CheckoutPanel({ checkoutUrl, isLoading, onCreateCheckout }) {
  return (
    <aside className="flex flex-col gap-4 border border-zinc-200 bg-white p-4">
      <div>
        <h2 className="text-lg font-semibold">Checkout test</h2>
        <p className="mt-1 text-sm text-zinc-500">{formatAmount(CHECKOUT_AMOUNT)}</p>
      </div>

      <button
        className="bg-zinc-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-zinc-400"
        disabled={isLoading}
        onClick={onCreateCheckout}
        type="button"
      >
        {isLoading ? "Creando..." : "Crear sesion"}
      </button>

      {checkoutUrl ? (
        <a
          className="border border-teal-700 px-4 py-3 text-center text-sm font-semibold text-teal-700 transition hover:bg-teal-50"
          href={checkoutUrl}
          rel="noreferrer"
          target="_blank"
        >
          Abrir Checkout
        </a>
      ) : null}
    </aside>
  );
}
