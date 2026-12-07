// 계정 사진(카카오) 또는 이름 첫 글자 원. 크기·색은 className으로 (사이드바는 sidebar-primary, 본문은 accent)
export function Avatar({ src, name, className = "size-10 bg-accent text-sm text-accent-foreground" }: { src?: string; name: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- 카카오 CDN 사진 한 장, next/image 원격 설정을 두지 않는다
    <img src={src} alt="" className={`${className} shrink-0 rounded-full object-cover`} referrerPolicy="no-referrer" />
  ) : (
    <span aria-hidden className={`${className} grid shrink-0 place-items-center rounded-full font-bold`}>
      {(name || "?")[0]}
    </span>
  );
}
