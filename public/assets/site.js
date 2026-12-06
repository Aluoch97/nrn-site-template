// Tap a video to play it. The YouTube player (privacy-enhanced, no cookies until play) loads only after the tap.
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-yt]');
  if (!b) return;
  const id = b.getAttribute('data-yt');
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
  f.title = b.getAttribute('aria-label') || 'Video';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  f.className = 'yt-frame';
  b.replaceWith(f);
});
// Close the phone menu after picking a link on the same page.
document.addEventListener('click', (e) => {
  if (e.target.closest('details.menu nav a')) e.target.closest('details.menu').open = false;
});
