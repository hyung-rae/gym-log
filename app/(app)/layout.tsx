import Link from "next/link";
import { signOut } from "@/app/login/actions";

const NAV = [
  { href: "/", label: "대시보드" },
  { href: "/members", label: "회원" },
  { href: "/attendance", label: "출석" },
  { href: "/classes", label: "수업" },
] as const;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto max-w-4xl p-4">
      <header className="mb-6 flex items-center gap-4 border-b border-neutral-200 pb-3 dark:border-neutral-800">
        <span className="font-bold">Gym Log</span>
        <nav className="flex gap-3 text-sm">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:underline">
              {n.label}
            </Link>
          ))}
        </nav>
        <form action={signOut} className="ml-auto">
          <button className="text-sm text-neutral-500 hover:underline">로그아웃</button>
        </form>
      </header>
      {children}
    </div>
  );
}
