import { AppHeader } from "@/components/app-header";

export default function GoalsLayout({ children }: LayoutProps<"/goals">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
