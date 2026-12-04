import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-6">
        <p className="text-lg font-semibold text-accent">Exorai</p>
        <h1 className="mt-4 mb-6 text-2xl font-bold">Log in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
