/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Lock, Mail, Eye, EyeOff, ShieldCheck, AlertCircle, Loader2 } from "lucide-react";
import { AuthUser, isRememberedLocally, setAuthSession } from "../utils/auth";

interface LoginScreenProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => isRememberedLocally());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    if (!trimmedEmail || !trimmedPassword) {
      setError("Please enter both your email address and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password: trimmedPassword }),
        credentials: "same-origin",
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503) {
        throw new Error(
          data?.error ||
            `Backend server not connected (HTTP ${res.status}). Use http://localhost:3001 locally, or deploy the Express backend and connect it.`
        );
      }
      if (!res.ok || !data?.success || !data?.token) {
        throw new Error(data?.error || "Invalid email or password.");
      }

      setAuthSession(data.token, data.user, rememberMe);
      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err?.message || "Unable to sign in. Please verify your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Subtle Background Glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden">
          {/* Header Brand */}
          <div className="bg-slate-900 px-8 py-8 text-center border-b border-slate-800">
            <div className="flex flex-col items-center space-y-3">
              <svg
                viewBox="0 0 140 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-20 h-auto text-white"
              >
                <mask id="pbi-login-mask">
                  <rect x="0" y="0" width="140" height="100" fill="white" />
                  <path
                    d="M 42 54 L 53 54 C 57 54, 58 56, 58 61 C 58 66, 57 68, 53 68 L 48 68 L 48 82 L 42 82 Z"
                    fill="black"
                  />
                  <path
                    d="M 48 59 L 51 59 C 52 59, 52 60, 52 61 C 52 62, 52 63, 51 63 L 48 63 Z"
                    fill="white"
                  />
                  <path
                    d="M 66 54 L 78 54 C 82 54, 84 56, 84 60 C 84 63, 82 65, 78 66 C 83 67, 85 69, 85 74 C 85 79, 82 82, 76 82 L 66 82 Z"
                    fill="black"
                  />
                  <path d="M 76 56 L 69 69 L 74 69 L 71 80 L 80 66 L 75 66 Z" fill="white" />
                  <rect x="92" y="54" width="6" height="28" fill="black" />
                </mask>
                <rect x="35" y="16" width="12" height="4" fill="currentColor" />
                <rect x="93" y="16" width="12" height="4" fill="currentColor" />
                <rect x="97" y="12" width="4" height="12" fill="currentColor" />
                <rect x="15" y="28" width="110" height="8" fill="currentColor" />
                <rect x="20" y="40" width="100" height="55" fill="none" stroke="currentColor" strokeWidth="4" />
                <rect x="26" y="48" width="88" height="40" fill="currentColor" mask="url(#pbi-login-mask)" />
              </svg>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  PRAKASH BATTERY & INVERTERS
                </h1>
                <p className="text-[11px] font-semibold text-blue-400 uppercase tracking-widest mt-0.5">
                  Billing & Inventory Control Panel
                </p>
              </div>
            </div>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 rounded-xl">
              <ShieldCheck size={16} className="text-blue-600 shrink-0" />
              <span>Authorized staff login required to access dashboard & data.</span>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-3 rounded-xl text-xs font-medium">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-bold text-slate-700">
                Email Address
              </label>
              <div className="relative">
                <Mail size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter admin email"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
              />
              <span>Keep me signed in on this device (saved in local storage)</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <Lock size={15} />
                  <span>Sign In to Dashboard</span>
                </>
              )}
            </button>
          </form>

          <div className="px-8 py-4 bg-slate-50 border-t border-slate-100 text-center text-[11px] text-slate-400">
            Protected session · Prakash Battery & Inverters, Pune
          </div>
        </div>
      </div>
    </div>
  );
}
