import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ReaderApp } from "@/components/reader-app";
import "./fonts.css";
import "../src/app/globals.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Stillpoint could not find its page root.");
}

createRoot(root).render(
  <StrictMode>
    <ReaderApp />
  </StrictMode>,
);
