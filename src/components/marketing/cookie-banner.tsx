"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "voyndra-cookie-ok";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(window.localStorage.getItem(KEY) !== "1");
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#0C2230] p-4 text-white shadow-lg sm:flex sm:items-center sm:justify-between sm:gap-4">
      <p className="text-sm text-white/75">
        Voyndra uses essential cookies for login and brand selection. Read the{" "}
        <Link href="/cookies" className="text-[#1EC8B8] underline">
          cookie policy
        </Link>
        .
      </p>
      <button
        type="button"
        className="v-btn mt-3 px-4 py-2 text-sm sm:mt-0"
        onClick={() => {
          window.localStorage.setItem(KEY, "1");
          setVisible(false);
        }}
      >
        Accept
      </button>
    </div>
  );
}
