/*
 * ONE OFF & LACE — the store preview: the header, the menu, sections that reveal
 * themselves once, and the product page (gallery, size, add to bag).
 *
 * Small on purpose. The page works without this file except for opening the menu.
 * The bag itself lives in shop.js, which is loaded before this file.
 */
;(function () {
  'use strict'

  var header = document.querySelector('[data-hdr]')
  var lockup = document.querySelector('[data-lockup]')
  var menu = document.querySelector('[data-menu]')
  var opener = document.querySelector('[data-menu-open]')

  // ── Header: clear over the opening, solid once the page moves ─────────────
  function onScroll() {
    if (header) header.classList.toggle('is-solid', window.scrollY > 8)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  // The small logo appears once the large one has left the screen.
  if (header && lockup && 'IntersectionObserver' in window) {
    new IntersectionObserver(
      function (entries) {
        header.classList.toggle('is-past-hero', !entries[0].isIntersecting)
      },
      { rootMargin: '-' + header.offsetHeight + 'px 0px 0px 0px' },
    ).observe(lockup)
  } else if (header) {
    header.classList.add('is-past-hero')
  }

  // ── Sections arrive once, when they are reached ────────────────────────────
  var sections = document.querySelectorAll('[data-reveal]')
  if ('IntersectionObserver' in window) {
    var seen = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-in')
          seen.unobserve(entry.target)
        })
      },
      // Early: by the time a section is on the screen it is already there.
      { rootMargin: '0px 0px 12% 0px' },
    )
    sections.forEach(function (section) {
      seen.observe(section)
    })
  } else {
    sections.forEach(function (section) {
      section.classList.add('is-in')
    })
  }

  // ── Two moments wait until they are really looked at: Sagit signs, and 1/1 ──
  Array.prototype.forEach.call(document.querySelectorAll('[data-moment]'), function (moment) {
    if (!('IntersectionObserver' in window)) {
      moment.classList.add('is-in')
      return
    }
    var waiting = new IntersectionObserver(
      function (entries) {
        // Reached from above, or passed in one jump to the end of the page.
        var entry = entries[entries.length - 1]
        if (!entry.isIntersecting || (entry.intersectionRatio < 0.35 && entry.boundingClientRect.top > 0)) return
        moment.classList.add('is-in')
        waiting.disconnect()
      },
      { threshold: [0, 0.1, 0.2, 0.35, 0.5] },
    )
    waiting.observe(moment)
  })

  // ── The garden: plants in the air go with the reader down the page ───────
  // Each plant has a pace: for every pixel the page is scrolled it travels that much up
  // the screen (one travels down), is carried sideways and turned a little, and when it
  // leaves the screen it comes in again from the other edge. The whole journey is worked
  // out once and handed to the browser as an animation tied to the scroll, so it runs
  // beside the page and no script runs while the page moves. Where a browser has no
  // scroll timelines the same journey is written once per frame. The slow breath of a
  // plant while the page is still is a CSS animation. Scrolling itself is untouched.
  var air = document.querySelector('[data-air]')
  if (air && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var MARGIN = 460 // more than the tallest plant: it leaves and returns out of sight
    var plants = Array.prototype.map.call(air.children, function (node, i) {
      var d = node.dataset
      return { node: node, pace: Number(d.pace), phase: i * 1.7, spin: Number(d.spin), sway: Number(d.sway), x: Number(d.x) / 100, y: Number(d.y) / 100 }
    })
    var wide = 0
    var tall = 0
    var running = []

    /** Where a plant is when the page is scrolled by y; `lap` counts its returns. */
    var place = function (plant, y) {
      var span = tall + MARGIN * 2
      var way = plant.y * tall + MARGIN - y * plant.pace
      var lap = Math.floor(way / span)
      return { lap: lap, left: plant.x * wide + Math.sin(y / 420 + plant.phase) * plant.sway * (wide < 760 ? 0.5 : 1), top: way - lap * span - MARGIN, turn: (y * plant.spin) / 1000 }
    }
    var write = function (at) {
      return 'translate3d(' + at.left.toFixed(1) + 'px,' + at.top.toFixed(1) + 'px,0) rotate(' + at.turn.toFixed(2) + 'deg)'
    }

    if (typeof window.ScrollTimeline === 'function') {
      var root = document.documentElement
      var timeline = new window.ScrollTimeline({ axis: 'block', source: root })
      var compose = function () {
        running.forEach(function (animation) { animation.cancel() })
        wide = window.innerWidth
        tall = window.innerHeight
        var end = Math.max(1, root.scrollHeight - tall)
        running = plants.map(function (plant) {
          var frames = []
          var last = null
          for (var y = 0; y <= end + 119; y += 120) {
            var spot = Math.min(y, end)
            var at = place(plant, spot)
            if (last && at.lap !== last.lap) {
              // It has left the screen: the same moment, at the other edge.
              var span = tall + MARGIN * 2
              var out = { left: at.left, top: at.top + (at.lap - last.lap) * span, turn: at.turn }
              frames.push({ offset: spot / end, transform: write(out) })
            }
            frames.push({ offset: spot / end, transform: write(at) })
            last = at
            if (spot === end) break
          }
          return plant.node.animate(frames, { fill: 'both', timeline: timeline })
        })
        // Absent on the opening screen, present from half a screen down.
        running.push(air.animate([{ offset: 0, opacity: 0 }, { offset: Math.min(1, (tall * 0.5) / end), opacity: 1 }, { offset: 1, opacity: 1 }], { fill: 'both', timeline: timeline }))
      }
      compose()
      // Again when the page changes its height (fonts, a turned phone), not on scroll.
      var size = ''
      var later = null
      new ResizeObserver(function () {
        var now = window.innerWidth + '×' + root.scrollHeight
        if (now === size) return
        size = now
        clearTimeout(later)
        later = setTimeout(compose, 180)
      }).observe(document.body)
    } else {
      var queued = false
      var drift = function () {
        queued = false
        air.style.opacity = String(Math.min(1, window.scrollY / (tall * 0.5)))
        plants.forEach(function (plant) { plant.node.style.transform = write(place(plant, window.scrollY)) })
      }
      var measure = function () {
        wide = window.innerWidth
        tall = window.innerHeight
        drift()
      }
      measure()
      window.addEventListener('scroll', function () {
        if (queued) return
        queued = true
        requestAnimationFrame(drift)
      }, { passive: true })
      window.addEventListener('resize', measure)
    }
  }

  // Photographs further down are decoded before they come into view, so that none is
  // decoded in the very frame it first appears.
  Array.prototype.forEach.call(document.querySelectorAll('img[loading="lazy"]'), function (image) {
    var ready = function () {
      if (image.decode) image.decode().catch(function () {})
    }
    if (image.complete) ready()
    else image.addEventListener('load', ready, { once: true })
  })

  // ── Product page: the gallery ─────────────────────────────────────────────
  // One photograph at a time. The browser does the moving (native scroll with snap),
  // so a swipe on a phone feels exactly like any other swipe. Arrows, the fine lines,
  // the keyboard and a mouse drag all ask for the same thing: "show photograph n".
  var gallery = document.querySelector('[data-gallery]')
  if (gallery) {
    var track = gallery.querySelector('[data-track]')
    var slides = Array.prototype.slice.call(gallery.querySelectorAll('[data-slide]'))
    var now = gallery.querySelector('[data-now]')
    var prev = gallery.querySelector('[data-prev]')
    var next = gallery.querySelector('[data-next]')
    var ticks = Array.prototype.slice.call(gallery.querySelectorAll('[data-go]'))
    var current = 0

    var show = function (index) {
      current = index
      if (now) now.textContent = String(index + 1)
      if (prev) prev.disabled = index === 0
      if (next) next.disabled = index === slides.length - 1
      ticks.forEach(function (tick, i) {
        tick.classList.toggle('is-on', i === index)
      })
    }

    var go = function (index) {
      var target = slides[Math.max(0, Math.min(slides.length - 1, index))]
      // Works the same in Hebrew and in English: the browser knows which way is "next".
      track.scrollTo({ behavior: 'smooth', left: target.offsetLeft - track.offsetLeft })
    }

    if ('IntersectionObserver' in window) {
      var watching = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) show(slides.indexOf(entry.target))
          })
        },
        { root: track, threshold: 0.6 },
      )
      slides.forEach(function (slide) {
        watching.observe(slide)
      })
    }

    if (prev) prev.addEventListener('click', function () { go(current - 1) })
    if (next) next.addEventListener('click', function () { go(current + 1) })
    ticks.forEach(function (tick) {
      tick.addEventListener('click', function () { go(Number(tick.dataset.go)) })
    })

    var forward = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    var backward = document.documentElement.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    track.addEventListener('keydown', function (event) {
      if (event.key === forward) { event.preventDefault(); go(current + 1) }
      if (event.key === backward) { event.preventDefault(); go(current - 1) }
    })

    // A mouse can drag the photographs as a finger would.
    var drag = null
    track.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      drag = { from: current, left: track.scrollLeft, moved: 0, x: event.clientX }
      track.classList.add('is-dragging')
      track.setPointerCapture(event.pointerId)
    })
    track.addEventListener('pointermove', function (event) {
      if (!drag) return
      drag.moved = event.clientX - drag.x
      track.scrollLeft = drag.left - drag.moved
    })
    var release = function () {
      if (!drag) return
      var moved = drag.moved
      var from = drag.from
      drag = null
      track.classList.remove('is-dragging')
      // A clear pull turns the page; a small one settles back.
      var way = document.documentElement.dir === 'rtl' ? 1 : -1
      if (Math.abs(moved) > 50) go(from + (moved * way > 0 ? 1 : -1))
      else go(from)
    }
    track.addEventListener('pointerup', release)
    track.addEventListener('pointercancel', release)
  }

  // ── Product page: choosing a size and adding to the bag ───────────────────
  var top = document.querySelector('[data-product]')
  var shop = window.OOLShop
  if (top) {
    var product = {}
    try {
      product = JSON.parse(top.dataset.product)
    } catch (_error) {
      product = {}
    }
    var sizes = top.querySelector('[data-sizes]')
    var hint = top.querySelector('[data-hint]')
    var stock = top.querySelector('[data-stock]')
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-add]'))
    var needText = hint ? hint.textContent : ''
    var working = false

    var chosen = function () {
      if (!sizes) return Object.keys(product.sizes || {})[0] || 'one'
      var input = sizes.querySelector('input:checked')
      return input ? input.value : null
    }

    var setState = function (state) {
      buttons.forEach(function (button) { button.dataset.state = state })
    }

    var settle = function () {
      var size = chosen()
      var ready = size !== null
      buttons.forEach(function (button) {
        if (ready) button.removeAttribute('aria-disabled')
        else button.setAttribute('aria-disabled', 'true')
      })
      if (hint) hint.textContent = ready ? '' : needText
      // Everything that exists of this piece is already in her bag: a single piece
      // can be there once. The button then says so, and opens the bag.
      setState(ready && shop && shop.cart.full(product.id, size) ? 'in' : 'idle')
    }

    /** The line of the bag for this piece in the chosen size: its snapshot. */
    var snapshot = function (size) {
      var line = { max: Math.max(1, Number((product.sizes || {})[size]) || 1), qty: 1, size: size }
      Object.keys(product).forEach(function (key) {
        if (key !== 'sizes') line[key] = product[key]
      })
      return line
    }

    if (sizes) {
      sizes.addEventListener('change', function (event) {
        var left = Number(event.target.dataset.stock)
        if (stock && stock.dataset.left && left > 0) stock.textContent = stock.dataset.left.replace('{n}', String(left))
        settle()
      })
    }

    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        if (button.getAttribute('aria-disabled') === 'true') {
          // Say what is missing, and point at it.
          if (hint) hint.textContent = needText
          if (sizes) {
            sizes.classList.remove('is-asked')
            void sizes.offsetWidth
            sizes.classList.add('is-asked')
            sizes.scrollIntoView({ behavior: 'smooth', block: 'center' })
            var first = sizes.querySelector('input:not(:disabled)')
            if (first) first.focus({ preventScroll: true })
          }
          return
        }
        if (!shop || working) return
        if (button.dataset.state === 'in') {
          shop.openBag()
          return
        }
        if (button.dataset.state !== 'idle') return

        // Three small beats, no more: the button works, says "added" while the bag in
        // the header answers, and then the bag opens with the piece arriving in it.
        working = true
        setState('busy')
        var size = chosen()
        setTimeout(function () {
          shop.cart.add(snapshot(size)).then(function (result) {
            if (hint) hint.textContent = ''
            if (!result.ok) {
              working = false
              settle()
              shop.openBag()
              return
            }
            setState('done')
            shop.greet()
            setTimeout(function () {
              working = false
              settle()
              shop.openBag(product.id + '|' + size)
            }, 650)
          })
        }, 450)
      })
    })

    if (shop) shop.cart.subscribe(function () { if (!working) settle() })
    settle()

    // "Size guide" opens the measurements and goes to them.
    document.querySelectorAll('[data-open]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        var fold = document.getElementById(link.dataset.open)
        if (!fold) return
        event.preventDefault()
        fold.open = true
        fold.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    })

    // On a phone the button follows once the main one has scrolled out of sight.
    var bar = document.querySelector('[data-sticky]')
    var main = top.querySelector('[data-action]')
    if (bar && main) {
      // Asked on every scroll rather than watched: after a fast flick or a jump the
      // main button can pass from "below the screen" to "above it" in one step.
      var waiting = false
      var place = function () {
        waiting = false
        bar.hidden = main.getBoundingClientRect().bottom > 0
      }
      window.addEventListener(
        'scroll',
        function () {
          if (waiting) return
          waiting = true
          requestAnimationFrame(place)
        },
        { passive: true },
      )
      place()
    }
  }

  // ── Menu ───────────────────────────────────────────────────────────────────
  if (!menu || !opener || typeof menu.showModal !== 'function') return

  var STATE = 'menu-open'
  var closing = null

  function open() {
    if (menu.open) return
    menu.classList.remove('is-closing')
    menu.showModal() // the browser keeps focus inside and closes on Escape
    opener.setAttribute('aria-expanded', 'true')
    // So the phone's Back button closes the menu instead of leaving the site.
    history.pushState({ overlay: STATE }, '')
  }

  function finish() {
    clearTimeout(closing)
    menu.classList.remove('is-closing')
    if (menu.open) menu.close()
    opener.setAttribute('aria-expanded', 'false')
  }

  /** Fades out briefly, then closes. `fromHistory` is true when Back was pressed. */
  function close(fromHistory) {
    if (!menu.open || menu.classList.contains('is-closing')) return
    menu.classList.add('is-closing')
    closing = setTimeout(finish, 180)
    if (!fromHistory && history.state && history.state.overlay === STATE) history.back()
  }

  opener.addEventListener('click', open)

  menu.querySelectorAll('[data-menu-close]').forEach(function (button) {
    button.addEventListener('click', function () {
      close(false)
    })
  })

  // Escape: run our own close so the history entry is tidied too.
  menu.addEventListener('cancel', function (event) {
    event.preventDefault()
    close(false)
  })

  window.addEventListener('popstate', function () {
    if (menu.open) close(true)
  })

  // Choosing a destination closes the menu.
  menu.addEventListener('click', function (event) {
    var link = event.target.closest('a')
    if (!link) return
    var href = link.getAttribute('href')
    if (href.charAt(0) === '#') {
      if (href === '#') event.preventDefault() // not built yet
      close(false)
      return
    }
    // Another page takes the place of the open menu in the history, so that Back
    // returns to the page as it was, not to an open menu.
    event.preventDefault()
    finish()
    location.replace(link.href)
  })
})()
