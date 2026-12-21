/*
 * ONE OFF & LACE — "The World of Sagit" prototype: the scroll journey.
 *
 * No library. The whole effect is a handful of layers moved with transforms, so a
 * small engine is enough and stays fully under our control:
 *
 *   scroll position → progress 0…1 (eased toward the finger, so nothing jerks)
 *   progress        → each layer's place, size, turn and opacity, from keyframes
 *
 * The page never takes over scrolling: it only reads it. Pinning is plain CSS
 * (`position: sticky`). The landing is the one moment that plays in real time rather
 * than with the scroll, so it always has the same precise settle.
 *
 * 2.5D, not fake 3D: a piece only tilts a few degrees and changes size and shadow.
 * No view of a garment is ever shown that was not photographed.
 */
;(function () {
  'use strict'

  var html = document.documentElement
  var moving = html.classList.contains('motion')
  var $ = function (selector, root) {
    return (root || document).querySelector(selector)
  }
  var $$ = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector))
  }

  var journey = $('[data-journey]')
  var stage = $('[data-stage]')
  var rail = $('[data-rail]')
  var bar = $('[data-bar]')
  var one = $('[data-one]')
  if (!journey || !stage) return

  var layer = {}
  $$('[data-t]').forEach(function (node) {
    layer[node.dataset.t] = node
  })
  var piece = {}
  $$('[data-f]').forEach(function (node) {
    piece[node.dataset.f] = node
  })
  var frame = {}
  $$('[data-frame]').forEach(function (node) {
    frame[node.dataset.frame] = node
  })
  var oneLayer = {}
  $$('[data-o]').forEach(function (node) {
    oneLayer[node.dataset.o] = node
  })

  // ── Small maths ────────────────────────────────────────────────────────────
  var clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v
  }
  var ease = {
    // Slow in, slow out: the default for everything that drifts.
    io: function (t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    },
    // Arrives gently: used for the last stretch before a landing.
    out: function (t) {
      return 1 - Math.pow(1 - t, 3)
    },
    lin: function (t) {
      return t
    },
  }
  var value = function (v) {
    return typeof v === 'function' ? v() : v
  }

  /** Value of a keyframed property at progress p. Keys: [progress, value, ease?]. */
  function at(keys, p) {
    var first = keys[0]
    if (p <= first[0]) return value(first[1])
    for (var i = 1; i < keys.length; i++) {
      var b = keys[i]
      if (p < b[0]) {
        var a = keys[i - 1]
        var u = (p - a[0]) / (b[0] - a[0])
        var from = value(a[1])
        return from + (value(b[1]) - from) * ease[b[2] || 'io'](u)
      }
    }
    return value(keys[keys.length - 1][1])
  }

  /** For things that switch rather than glide (which layer is in front). */
  function step(keys, p) {
    var current = keys[0][1]
    for (var i = 0; i < keys.length; i++) if (p >= keys[i][0]) current = keys[i][1]
    return current
  }

  // ── What the page measures: the stage, and where each frame hangs ──────────
  var W = 1
  var H = 1
  var base = 1 // width of a floating piece at scale 1, in px
  var phone = false
  var slot = { azure: { w: 1, x: 0, y: 0 }, coral: { w: 1, x: 0, y: 0 } }
  var pitch = 0 // phone: distance from one frame to the next, in % of the width

  function measure() {
    phone = window.matchMedia('(max-width: 760px)').matches
    W = stage.clientWidth
    H = moving ? stage.clientHeight : window.innerHeight
    base = piece.coral.offsetWidth
    fit = clamp(H / W / (phone ? 1.95 : 0.58), 0.62, 1)

    // Read the frames where they rest, without any of the journey's own movement.
    if (layer.atelier) layer.atelier.style.transform = ''
    if (rail) rail.style.transform = ''
    var s = stage.getBoundingClientRect()
    var rect = {}
    Object.keys(frame).forEach(function (key) {
      var r = frame[key].getBoundingClientRect()
      rect[key] = r
      slot[key] = {
        w: (r.width / W) * 100,
        x: ((r.left + r.width / 2 - (s.left + W / 2)) / W) * 100,
        y: ((r.top + r.height / 2 - (s.top + H / 2)) / H) * 100,
      }
    })

    if (phone && rect.coral && rect.azure) {
      // The frames pass one at a time through the same place: the first one's.
      pitch = ((rect.azure.left - rect.coral.left) / W) * 100
      slot.azure = slot.coral
    } else {
      pitch = 0
    }
  }

  // On a screen that is wide and short (or a phone that is short), every piece is drawn
  // a little smaller so it still fits. The landing sizes are exact and never scaled.
  var fit = 1

  var T = function (key, prop) {
    return function () {
      return prop === 'w' ? slot[key].w / fit : slot[key][prop]
    }
  }
  var shift = function (n) {
    return function () {
      return -pitch * n
    }
  }

  // ── The choreography ───────────────────────────────────────────────────────
  // x and w are in % of the stage width, y in % of its height, turns in degrees.
  // Chapters:  0 hero · .15 statement · .43 maker's mark · .59 atelier · landings.
  var LAND_DESKTOP = { azure: 0.745, coral: 0.66 }
  var LAND_PHONE = { azure: 0.81, coral: 0.66 }
  var land = LAND_DESKTOP

  function desktopScene() {
    return {
      pieces: {
        coral: {
          x: [[0, -36], [0.14, -36], [0.3, -22], [0.4, -19], [0.52, 37], [0.585, 36], [0.655, T('coral', 'x'), 'out']],
          y: [[0, 7], [0.14, 5], [0.3, 5], [0.4, 3], [0.52, -27], [0.585, -25], [0.655, T('coral', 'y'), 'out']],
          w: [[0, 35], [0.14, 35], [0.3, 42], [0.4, 42], [0.52, 17], [0.585, 17.5], [0.655, T('coral', 'w'), 'out']],
          ry: [[0, 14], [0.14, 10], [0.3, -9], [0.4, -6], [0.52, 16], [0.585, 10], [0.655, 0, 'out']],
          rz: [[0, -5], [0.14, -4], [0.3, 2.5], [0.4, 2], [0.52, -4], [0.585, -2], [0.655, 0, 'out']],
          z: [[0, 5], [0.45, 2], [0.59, 5]],
        },
        azure: {
          x: [[0, 37], [0.14, 37], [0.3, 4], [0.4, 2], [0.52, -24], [0.6, -25], [0.67, -31], [0.74, T('azure', 'x'), 'out']],
          y: [[0, -1], [0.14, -3], [0.3, -29], [0.4, -27], [0.52, 5], [0.6, 4], [0.67, 10], [0.74, T('azure', 'y'), 'out']],
          w: [[0, 31], [0.14, 31], [0.3, 16], [0.4, 16.5], [0.52, 45], [0.6, 43], [0.67, 30], [0.74, T('azure', 'w'), 'out']],
          ry: [[0, -15], [0.14, -12], [0.3, 12], [0.4, 9], [0.52, -11], [0.6, -8], [0.67, -10], [0.74, 0, 'out']],
          rz: [[0, 4], [0.14, 3], [0.3, -3], [0.4, -2], [0.52, 3], [0.6, 2], [0.67, 3], [0.74, 0, 'out']],
          z: [[0, 2], [0.45, 5]],
        },
      },
      rail: [[0, 0]],
    }
  }

  function phoneScene() {
    return {
      pieces: {
        coral: {
          x: [[0, -30], [0.14, -28], [0.3, -8], [0.4, -6], [0.52, -34], [0.585, -30], [0.655, T('coral', 'x'), 'out'], [0.72, T('coral', 'x')], [0.765, shift(1)]],
          y: [[0, 37], [0.14, 35], [0.3, 17], [0.4, 15], [0.52, 1], [0.585, 3], [0.655, T('coral', 'y'), 'out']],
          w: [[0, 84], [0.14, 84], [0.3, 96], [0.4, 96], [0.52, 44], [0.585, 48], [0.655, T('coral', 'w'), 'out']],
          ry: [[0, 12], [0.14, 9], [0.3, -7], [0.4, -5], [0.52, 12], [0.585, 8], [0.655, 0, 'out']],
          rz: [[0, -6], [0.14, -5], [0.3, 2], [0.4, 2], [0.52, -4], [0.585, -2], [0.655, 0, 'out']],
          z: [[0, 5], [0.45, 2], [0.59, 5]],
        },
        azure: {
          x: [[0, 36], [0.14, 36], [0.3, -30], [0.4, -28], [0.52, 6], [0.57, 8], [0.63, 85], [0.75, 80], [0.805, T('azure', 'x'), 'out']],
          y: [[0, 41], [0.14, 39], [0.3, -13], [0.4, -11], [0.52, 20], [0.57, 18], [0.63, 12], [0.75, 8], [0.805, T('azure', 'y'), 'out']],
          w: [[0, 66], [0.14, 66], [0.3, 38], [0.4, 39], [0.52, 96], [0.57, 92], [0.63, 72], [0.75, 72], [0.805, T('azure', 'w'), 'out']],
          ry: [[0, -12], [0.14, -10], [0.3, 10], [0.4, 8], [0.52, -9], [0.57, -7], [0.63, -12], [0.75, -9], [0.805, 0, 'out']],
          rz: [[0, 5], [0.14, 4], [0.3, -3], [0.4, -2], [0.52, 3], [0.57, 2], [0.63, 4], [0.75, 3], [0.805, 0, 'out']],
          z: [[0, 2], [0.45, 5]],
        },
      },
      // The row of frames slides along once the first piece has landed.
      rail: [[0, 0], [0.72, 0], [0.765, shift(1)]],
    }
  }

  // Layers that are the same on every screen.
  var shared = {
    hero: { o: [[0, 1], [0.08, 1], [0.14, 0]], y: [[0, 0], [0.14, -7]] },
    lockup: { s: [[0, 1], [0.14, 0.6]], y: [[0, 0], [0.14, -16]] },
    statement: { o: [[0.15, 0], [0.21, 1], [0.36, 1], [0.42, 0]] },
    megaA: { x: [[0.15, 7], [0.42, -7, 'lin']] },
    megaB: { x: [[0.15, -7], [0.42, 7, 'lin']] },
    turn: { o: [[0.43, 0], [0.48, 1], [0.555, 1], [0.6, 0]], y: [[0.43, 3], [0.48, 0]] },
    atelier: { o: [[0.59, 0], [0.635, 1]], y: [[0.59, 4], [0.635, 0]] },
    wall: { o: [[0.5, 0], [0.62, 1]] },
    more: { o: [[0.84, 0], [0.88, 1]] },
    hint: { o: [[0, 1], [0.04, 0]] },
    // Depth: the background florals barely move, the soft foreground ones rush past.
    floA: { y: [[0, 0], [0.62, -22, 'lin']], o: [[0, 1], [0.48, 0.9], [0.6, 0]] },
    floB: { y: [[0, 0], [0.62, -10, 'lin']], o: [[0, 1], [0.48, 0.9], [0.6, 0]] },
    floFront: { y: [[0, 0], [0.5, -170, 'lin']], x: [[0, 0], [0.5, -5, 'lin']] },
    floFront2: { y: [[0.16, 0], [0.62, -230, 'lin']], x: [[0.16, 0], [0.62, 4, 'lin']] },
  }

  var scene = null

  function build() {
    scene = phone ? phoneScene() : desktopScene()
    land = phone ? LAND_PHONE : LAND_DESKTOP
  }

  // ── Drawing one moment of the journey ──────────────────────────────────────
  function drawPiece(key, p) {
    var node = piece[key]
    var k = scene.pieces[key]
    var width = (at(k.w, p) / 100) * W * fit
    var scale = width / base
    var x = (at(k.x, p) / 100) * W
    var y = (at(k.y, p) / 100) * H
    // Nearer pieces cast a softer shadow that falls further away.
    var near = clamp(scale, 0.3, 1)
    node.style.transform =
      'translate3d(calc(-50% + ' + x.toFixed(2) + 'px), calc(-50% + ' + y.toFixed(2) + 'px), 0) perspective(1100px) rotateY(' +
      at(k.ry, p).toFixed(2) + 'deg) rotateZ(' + at(k.rz, p).toFixed(2) + 'deg) scale(' + scale.toFixed(4) + ')'
    node.style.zIndex = step(k.z, p)
    node.style.setProperty('--sd', (1.5 + near * 4).toFixed(2))
    node.style.setProperty('--so', (0.26 - near * 0.1).toFixed(3))
  }

  function drawLayer(key, p) {
    var node = layer[key]
    var k = shared[key]
    if (!node || !k) return
    if (k.o) {
      var o = at(k.o, p)
      node.style.opacity = o.toFixed(3)
      node.style.visibility = o < 0.01 ? 'hidden' : 'visible'
    }
    if (k.x || k.y || k.s) {
      var x = k.x ? (at(k.x, p) / 100) * W : 0
      var y = k.y ? (at(k.y, p) / 100) * H : 0
      var s = k.s ? at(k.s, p) : 1
      node.style.transform = 'translate3d(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px, 0) scale(' + s.toFixed(4) + ')'
    }
  }

  var landed = { azure: false, coral: false }

  function draw(p) {
    Object.keys(piece).forEach(function (key) {
      drawPiece(key, p)
    })

    if (!moving) return

    Object.keys(shared).forEach(function (key) {
      drawLayer(key, p)
    })
    if (rail) rail.style.transform = 'translate3d(' + ((at(scene.rail, p) / 100) * W).toFixed(2) + 'px, 0, 0)'

    // The landing itself plays in real time: once a piece is in place, the
    // photograph opens around it. A little slack stops it flickering at the edge.
    Object.keys(land).forEach(function (key) {
      var now = landed[key] ? p > land[key] - 0.012 : p >= land[key]
      if (now !== landed[key]) {
        landed[key] = now
        piece[key].classList.toggle('is-landed', now)
        frame[key].classList.toggle('is-landed', now)
      }
    })

    if (bar) bar.classList.toggle('is-compact', p > 0.105)
  }

  // ── One of One: the piece comes out of the dark ────────────────────────────
  var oneKeys = {
    figure: { o: [[0, 0], [0.35, 0.9], [1, 1]], s: [[0, 1.22], [1, 1, 'out']] },
    piece: { s: [[0, 0.9], [0.7, 1, 'out']], y: [[0, 7], [0.7, 0, 'out']], ry: [[0, -16], [0.7, 0, 'out']] },
    // The piece itself is dimmed and then lit: it steps out of the dark, untouched.
    light: [[0, 0.07], [0.1, 0.07], [0.62, 1]],
    text: { o: [[0.55, 0], [0.8, 1]], y: [[0.55, 3], [0.8, 0, 'out']] },
  }

  function drawOne(q) {
    if (!moving || !one) return
    var h = window.innerHeight
    var f = oneKeys.figure
    oneLayer.figure.style.opacity = at(f.o, q).toFixed(3)
    oneLayer.figure.style.transform = 'scale(' + at(f.s, q).toFixed(4) + ')'
    var k = oneKeys.piece
    oneLayer.piece.style.transform =
      'translate3d(0, ' + ((at(k.y, q) / 100) * h).toFixed(2) + 'px, 0) perspective(1100px) rotateY(' + at(k.ry, q).toFixed(2) + 'deg) scale(' + at(k.s, q).toFixed(4) + ')'
    oneLayer.piece.style.filter = 'brightness(' + at(oneKeys.light, q).toFixed(3) + ')'
    var t = oneKeys.text
    oneLayer.text.style.opacity = at(t.o, q).toFixed(3)
    oneLayer.text.style.transform = 'translate3d(0, ' + ((at(t.y, q) / 100) * h).toFixed(2) + 'px, 0)'
  }

  // ── Following the scroll ───────────────────────────────────────────────────
  function progressOf(section) {
    var r = section.getBoundingClientRect()
    var distance = r.height - window.innerHeight
    return distance > 0 ? clamp(-r.top / distance, 0, 1) : 0
  }

  var p = 0
  var q = 0
  var running = false
  var before = 0
  var FOLLOW_MS = 110 // how long the picture takes to catch up with the finger

  function tick(now) {
    var dt = Math.min(64, now - before)
    before = now
    var follow = 1 - Math.exp(-dt / FOLLOW_MS)

    var wantP = progressOf(journey)
    var wantQ = one ? progressOf(one) : 0
    p += (wantP - p) * follow
    q += (wantQ - q) * follow
    if (Math.abs(wantP - p) < 0.00015) p = wantP
    if (Math.abs(wantQ - q) < 0.00015) q = wantQ

    draw(p)
    drawOne(q)
    darkBar()

    if (p !== wantP || q !== wantQ) {
      requestAnimationFrame(tick)
    } else {
      running = false
    }
  }

  function wake() {
    if (running) return
    running = true
    before = performance.now()
    requestAnimationFrame(tick)
  }

  /** Over the dark sections the header turns to ivory lettering. */
  function darkBar() {
    if (!bar || !one) return
    var top = one.getBoundingClientRect().top
    bar.classList.toggle('on-dark', top <= bar.offsetHeight / 2)
  }

  function refresh() {
    measure()
    build()
    if (moving) {
      p = progressOf(journey)
      q = one ? progressOf(one) : 0
      draw(p)
      drawOne(q)
    } else {
      // At rest the pieces simply keep their opening places.
      draw(0)
      if (bar) bar.classList.toggle('is-compact', window.scrollY > window.innerHeight * 0.5)
    }
    darkBar()
  }

  refresh()
  window.addEventListener('load', refresh)

  /** Jump straight to a moment of the journey, 0…1 — for checking and for screenshots. */
  window.worldSeek = function (to) {
    window.scrollTo(0, journey.offsetTop + to * (journey.offsetHeight - window.innerHeight))
    p = progressOf(journey)
    q = one ? progressOf(one) : 0
    draw(p)
    drawOne(q)
    darkBar()
    return p
  }

  var resizing
  var lastWidth = window.innerWidth
  window.addEventListener('resize', function () {
    // A phone's address bar hiding changes the height many times a second while
    // scrolling; only a real change of width rebuilds the composition.
    if (window.innerWidth === lastWidth && moving) return
    lastWidth = window.innerWidth
    clearTimeout(resizing)
    resizing = setTimeout(refresh, 120)
  })

  if (moving) {
    window.addEventListener('scroll', wake, { passive: true })
    wake()
  } else {
    window.addEventListener(
      'scroll',
      function () {
        if (bar) bar.classList.toggle('is-compact', window.scrollY > window.innerHeight * 0.5)
        darkBar()
      },
      { passive: true },
    )
  }

  // ── The collection reveals itself as it is reached ─────────────────────────
  if (moving && 'IntersectionObserver' in window) {
    var seen = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            seen.unobserve(entry.target)
          }
        })
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    )
    $$('[data-reveal]').forEach(function (node) {
      seen.observe(node)
    })
  } else {
    $$('[data-reveal]').forEach(function (node) {
      node.classList.add('is-in')
    })
  }
})()
