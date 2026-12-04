"use client";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="card space-y-3">
      <p className="text-sm">화면을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
      <button className="btn-ghost" onClick={retry}>다시 시도</button>
    </div>
  );
}
