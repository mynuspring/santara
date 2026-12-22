"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Channel } from "@/lib/messaging/types";
import { CODE_LENGTH, cleanCode } from "@/lib/phone-code";
import { btn, card, cx, input } from "@/components/ui/styles";

interface Props {
  channel: Channel;
  phone: string;
  onVerified: () => void;
  onChangeNumber: () => void;
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, json: await res.json().catch(() => ({})) };
}

const OFFLINE = "We couldn't reach the server. Check your connection and try again.";

/** Sends a code as soon as it appears, then asks for it. */
export function PhoneCode({ channel, phone, onVerified, onChangeNumber }: Props) {
  const [id, setId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"sending" | "checking" | null>("sending");
  const [wait, setWait] = useState(0); // seconds until another code can be sent
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const send = useCallback(async () => {
    setBusy("sending");
    setError(null);
    setCode("");
    try {
      const { ok, json } = await post("/api/phone/code", { phone });
      if (ok) {
        setId(json.id);
        setWait(json.resendSeconds);
      } else {
        setError(json?.error?.message ?? "Something went wrong. Please try again.");
        setWait(json?.error?.retrySeconds ?? 0);
      }
    } catch {
      setError(OFFLINE);
    }
    setBusy(null);
  }, [phone]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send();
  }, [send]);

  useEffect(() => {
    if (id) field.current?.focus();
  }, [id]);

  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setWait((w) => Math.max(w - 1, 0)), 1000);
    return () => clearInterval(t);
  }, [waiting]);

  async function check(value: string) {
    if (!id || busy) return;
    if (value.length !== CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-digit code.`);
      return;
    }
    setBusy("checking");
    setError(null);
    try {
      const { ok, json } = await post("/api/phone/verify", { id, phone, code: value });
      if (ok) {
        onVerified();
        return;
      }
      setError(json?.error?.message ?? "Something went wrong. Please try again.");
      setCode("");
      field.current?.focus();
    } catch {
      setError(OFFLINE);
    }
    setBusy(null);
  }

  const via = channel === "whatsapp" ? "on WhatsApp" : "by SMS";

  return (
    <form
      noValidate
      className={cx(card, "mt-6 p-5")}
      onSubmit={(e) => {
        e.preventDefault();
        void check(code);
      }}
    >
      <h3 className="text-lg">Confirm your mobile number</h3>
      <p className="mt-1 text-sm text-muted" role="status">
        {id ? (
          <>
            We sent a {CODE_LENGTH}-digit code {via} to <strong className="whitespace-nowrap text-ink">{phone}</strong>.
            {resent && " Use the newest one."}
          </>
        ) : busy === "sending" ? (
          <>
            Sending a code {via} to <strong className="whitespace-nowrap text-ink">{phone}</strong>…
          </>
        ) : (
          <>
            We need to send a code {via} to <strong className="whitespace-nowrap text-ink">{phone}</strong> before you pay.
          </>
        )}
      </p>

      {id && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="phone-code" className="mb-1.5 block text-sm font-bold">
              Code
            </label>
            <input
              id="phone-code"
              ref={field}
              className={cx(input, "!w-44 text-center text-xl font-semibold tracking-[0.3em]")}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => {
                const next = cleanCode(e.target.value);
                setCode(next);
                if (next.length === CODE_LENGTH && next !== code) void check(next);
              }}
              aria-invalid={!!error}
              aria-describedby={error ? "phone-code-error" : undefined}
            />
          </div>
          <button type="submit" disabled={busy !== null} className={cx(btn.base, btn.primary)}>
            {busy === "checking" ? "Checking…" : "Confirm and pay"}
          </button>
        </div>
      )}

      {id && !waiting && !error && (
        <p className="mt-3 text-sm text-muted">
          Nothing yet? Check the number{channel === "whatsapp" ? " is right and has WhatsApp" : ""}, or send a new code.
        </p>
      )}

      {error && (
        <p id="phone-code-error" role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-3 -ml-3 flex flex-wrap items-center">
        <button
          type="button"
          onClick={() => {
            if (id) setResent(true);
            void send();
          }}
          disabled={busy !== null || waiting}
          className={cx(btn.base, btn.ghost, "!px-3 text-sm tabular-nums")}
        >
          {waiting ? `Send a new code${wait <= 60 ? ` in ${wait}s` : " later"}` : id ? "Send a new code" : "Send the code"}
        </button>
        <button type="button" onClick={onChangeNumber} className={cx(btn.base, btn.ghost, "!px-3 text-sm")}>
          Change number
        </button>
      </div>
    </form>
  );
}
