"use client";

import { useSyncExternalStore } from "react";
import { ReaderApp } from "@/components/reader-app";
import { ReaderSkeleton } from "@/components/reader-skeleton";

function subscribe(onStoreChange: () => void) {
  const id = window.requestAnimationFrame(() => onStoreChange());
  return () => window.cancelAnimationFrame(id);
}

function getSnapshot() {
  return true;
}

function getServerSnapshot() {
  return false;
}

export function ReaderRoot() {
  const ready = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!ready) return <ReaderSkeleton />;
  return <ReaderApp />;
}
