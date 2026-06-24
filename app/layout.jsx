import "./globals.css";

export const metadata = {
  title: "Orders Realtime",
  description: "Supabase Realtime orders with Stripe test checkout",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
