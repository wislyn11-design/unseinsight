import Link from "next/link";

export default function MyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-14 text-slate-900 sm:py-20">
      <section className="mx-auto w-full max-w-lg rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <h1 className="text-2xl font-bold sm:text-3xl">마이페이지</h1>
        <p className="mt-4 text-slate-600">마이페이지는 준비 중입니다.</p>
        <Link href="/home" className="mt-7 inline-flex rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">
          홈으로 돌아가기
        </Link>
      </section>
    </main>
  );
}
