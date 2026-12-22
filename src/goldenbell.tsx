import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import GoldenBell from "./quiz/GoldenBell";
import "./quiz/goldenbell.css";

createRoot(document.getElementById("root")!).render(<StrictMode><GoldenBell /></StrictMode>);
