/* Click-to-play videos for the homepage and /learn.
 *
 * Paste the YouTube id here (the part after "v=" or "youtu.be/"). It is the
 * only place an id lives. YouTube loads only after someone presses play, so the
 * page stays fast and sets no YouTube cookies before that.
 */
(function () {
  'use strict';
  var VIDEOS = {
    overview: 'k3rQVB-IfIE',
    costs: 'ptXARhwn_HA',
    fly: '5VVebR9-bDE',
    logbook: 'j4gu8nlQh8I'
  };
  // Local previews can play a file from preview-only/ (never committed) until the id is in.
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  document.querySelectorAll('.vid[data-video]').forEach(function (box) {
    var key = box.getAttribute('data-video'), id = VIDEOS[key];
    var btn = box.querySelector('button');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var el;
      if (id) {
        el = document.createElement('iframe');
        el.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1';
        el.title = btn.getAttribute('data-title') || 'Venturi video';
        el.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        el.allowFullscreen = true;
        el.referrerPolicy = 'strict-origin-when-cross-origin';
      } else if (local) {
        el = document.createElement('video');
        el.src = '/preview-only/' + key + '.mp4';
        el.controls = true; el.autoplay = true; el.playsInline = true;
      } else { return; }
      box.replaceChild(el, btn);
      el.focus();
    });
  });
})();
