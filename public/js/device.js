// Squad Chess — picks the layout before the page is drawn.
// Phones (and narrow windows) get html.mobile, which switches on css/mobile.css; everything else keeps the desktop layout.
(function () {
  const ua = navigator.userAgent || '';
  const phoneUA = /iPhone|iPod|Android.+Mobile|Windows Phone|Mobile Safari/i.test(ua) && !/iPad|Tablet/i.test(ua);
  const touchPhone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600;
  const pick = () => document.documentElement.classList.toggle('mobile', phoneUA || touchPhone || innerWidth <= 760);
  pick();
  addEventListener('resize', pick);
})();
