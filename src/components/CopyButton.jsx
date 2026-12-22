import { useEffect, useState } from "react";
import { copyText } from "../utils/clipboard.js";

export function CopyButton({ text, label = "Скопировать", className = "btn btn-secondary" }) {
  const [result, setResult] = useState("");

  useEffect(() => {
    if (!result) return undefined;
    const timer = setTimeout(() => setResult(""), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <button
      type="button"
      className={className}
      onClick={async () => setResult((await copyText(text)) ? "Скопировано" : "Выделите и скопируйте вручную")}
    >
      <span aria-live="polite">{result || label}</span>
    </button>
  );
}
