"use client";
import { Suspense, useEffect, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

function AdminUrlSyncInner({ onSearch, onActionNew }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const lastActionRef = useRef("");
  const lastSearchRef = useRef("");
  const onSearchRef = useRef(onSearch);
  const onActionNewRef = useRef(onActionNew);

  useEffect(() => {
    onSearchRef.current = onSearch;
    onActionNewRef.current = onActionNew;
  }, [onSearch, onActionNew]);

  const searchVal = searchParams.get("search") || "";
  const actionVal = searchParams.get("action") || "";

  useEffect(() => {
    if (onSearchRef.current && searchVal && lastSearchRef.current !== `${pathname}:${searchVal}`) {
      lastSearchRef.current = `${pathname}:${searchVal}`;
      Promise.resolve().then(() => {
        onSearchRef.current?.(searchVal);
      });
    } else if (!searchVal) {
      lastSearchRef.current = "";
    }
  }, [searchVal, pathname]);

  useEffect(() => {
    const tokenKey = `${pathname}:${actionVal}`;
    if (onActionNewRef.current && actionVal === "new" && lastActionRef.current !== tokenKey) {
      lastActionRef.current = tokenKey;
      Promise.resolve().then(() => {
        onActionNewRef.current?.();
        router.replace(pathname, { scroll: false });
      });
    } else if (!actionVal) {
      lastActionRef.current = "";
    }
  }, [actionVal, pathname, router]);

  return null;
}

export default function AdminUrlSync({ onSearch, onActionNew }) {
  return (
    <Suspense fallback={null}>
      <AdminUrlSyncInner onSearch={onSearch} onActionNew={onActionNew} />
    </Suspense>
  );
}
