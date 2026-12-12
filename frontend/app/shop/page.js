import ShopPageClient from "@/components/ShopPageClient";
import { getAllCategories, getAllProducts, searchProductsAPI } from "@/services/api/productService";

export const metadata = {
  title: "Shop All – Tervana",
  description:
    "Browse Tervana's full range of bamboo and hemp everyday clothing — T-shirts and innerwear for men and women.",
};

export default async function ShopPage({ searchParams }) {
  const sp = await searchParams;
  const search = sp?.search || sp?.q || "";
  const category = sp?.category || "";
  const gender = sp?.gender || "";
  const collection = sp?.collection || "";

  const apiFilters = {
    ...(category ? { category } : {}),
    ...(gender ? { gender } : {}),
    ...(collection ? { collection } : {}),
  };

  const [categories, productResult] = await Promise.all([
    getAllCategories(),
    search ? searchProductsAPI(search, apiFilters) : getAllProducts(apiFilters),
  ]);

  return (
    <ShopPageClient
      key={`${search}-${category}-${gender}-${collection}`}
      initialSearch={search}
      initialCategory={category}
      initialGender={gender}
      initialCollection={collection}
      initialCategories={categories}
      initialProducts={productResult.products || []}
      initialTotal={productResult.total ?? 0}
    />
  );
}
