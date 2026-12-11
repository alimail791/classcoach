/*
 * ClassCoach course-finder — puts a college's course-fit test on its own website.
 *
 *   <div id="classcoach-course-finder" data-college="inspiria"></div>
 *   <script src="https://www.classcoach.in/course-finder.js" async></script>
 *
 * The test runs inside a frame that grows to fit each page (start form,
 * report) and stays at screen height during the test itself.
 */
(function () {
  var ORIGIN = 'https://www.classcoach.in';
  try {
    var me = document.currentScript && document.currentScript.src;
    if (me) ORIGIN = new URL(me).origin;
  } catch (e) {}

  function mount(box) {
    if (box.getAttribute('data-cc-ready')) return;
    box.setAttribute('data-cc-ready', '1');
    var college = (box.getAttribute('data-college') || '').replace(/[^a-z0-9-]/gi, '');
    if (!college) return;
    var frame = document.createElement('iframe');
    // data-path is only for ClassCoach's own demo pages (e.g. "inspiria/demo/start").
    var path = (box.getAttribute('data-path') || '').replace(/[^a-z0-9\/-]/gi, '') || college;
    frame.src = ORIGIN + '/' + path + '?embed=1';
    frame.title = 'Find your right course';
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('allow', 'clipboard-write');
    frame.style.cssText = 'width:100%;max-width:880px;display:block;margin:0 auto;border:0;height:760px;background:transparent;';
    box.appendChild(frame);

    var fixedHeight = function () { return Math.max(560, Math.round(window.innerHeight * 0.9)) + 'px'; };
    var fixed = false;
    window.addEventListener('message', function (e) {
      if (e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
      var d = e.data;
      if (d.classcoach === 'page') {
        fixed = false;
        var top = frame.getBoundingClientRect().top;
        if (top < 0 || top > window.innerHeight * 0.6) frame.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (d.classcoach === 'fixed') {
        fixed = true;
        frame.style.height = fixedHeight();
      } else if (d.classcoach === 'resize' && !fixed && d.height > 0) {
        frame.style.height = Math.min(d.height + 4, 20000) + 'px';
      }
    });
    window.addEventListener('resize', function () { if (fixed) frame.style.height = fixedHeight(); });
  }

  function run() {
    var boxes = document.querySelectorAll('#classcoach-course-finder, .classcoach-course-finder');
    for (var i = 0; i < boxes.length; i++) mount(boxes[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
