import OrderHistoryList from "@/components/OrderHistoryList";

export const metadata = {
  title: "My Orders – Tervana",
  description: "Track and review all your past and active Tervana orders.",
};

export default function OrdersPage() {
  return <OrderHistoryList />;
}
