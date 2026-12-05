import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";

/** The frame of every page that needs signing in. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {/* The active link depends on the URL, unknown while prerendering dynamic routes. */}
      <Suspense fallback={<div className="md:w-60 md:shrink-0" />}>
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-7xl flex-1 2xl:max-w-[96rem] space-y-6 px-4 pb-10 md:px-8">
          {children}
        </main>
      </div>
    </>
  );
}
