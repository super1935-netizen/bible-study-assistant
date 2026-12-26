/** 새 버전이 올라오면 이미 열려 있던 앱도 스스로 새 버전으로 바뀌게 한다.
 *  막 열었거나 화면이 가려져 있으면 바로 새로고침하고, 읽는 중이면 알림 단추만 띄운다. */
export function watchForUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let controlled = !!sw.controller;
  let touched = false;
  let waiting = false;
  const touch = () => { touched = true; };
  addEventListener("pointerdown", touch, { once: true });
  addEventListener("keydown", touch, { once: true });

  sw.addEventListener("controllerchange", () => {
    if (!controlled) { controlled = true; return; } // 처음 설치
    if (waiting) return;
    waiting = true;
    if (!touched || document.hidden) { location.reload(); return; }
    const b = document.createElement("button");
    b.className = "update-toast";
    b.textContent = "새 해설이 올라왔어요. 눌러서 바로 보기";
    b.onclick = () => location.reload();
    document.body.append(b);
  });

  const check = () => { sw.getRegistration().then((r) => r?.update()).catch(() => {}); };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) check();
    else if (waiting) location.reload();
  });
  setInterval(() => { if (!document.hidden) check(); }, 5 * 60_000);
}
