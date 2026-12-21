/*
 * ONE OFF & LACE — the store preview: the header, the menu, sections that reveal
 * themselves once, and the product page (gallery, size, add to bag).
 *
 * Small on purpose. The page works without this file except for opening the menu.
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
      { rootMargin: '0px 0px -18% 0px', threshold: 0.12 },
    )
    sections.forEach(function (section) {
      seen.observe(section)
    })
  } else {
    sections.forEach(function (section) {
      section.classList.add('is-in')
    })
  }

  // ── The bag (a stand-in until the real one is built in step 5) ────────────
  // Kept for the visit only, so the count in the header follows from page to page.
  var bag = []
  try {
    bag = JSON.parse(sessionStorage.getItem('ool-bag') || '[]')
  } catch (error) {
    bag = []
  }
  var countNode = document.querySelector('.tool__count')

  function showCount() {
    if (countNode) countNode.textContent = String(bag.length)
  }

  function keep() {
    try {
      sessionStorage.setItem('ool-bag', JSON.stringify(bag))
    } catch (error) {
      /* private browsing: the count simply lasts for this page */
    }
    showCount()
  }
  showCount()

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
  if (top) {
    var product = {}
    try {
      product = JSON.parse(top.dataset.product)
    } catch (error) {
      product = {}
    }
    var sizes = top.querySelector('[data-sizes]')
    var hint = top.querySelector('[data-hint]')
    var stock = top.querySelector('[data-stock]')
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-add]'))
    var needText = hint ? hint.textContent : ''

    var chosen = function () {
      var input = sizes ? sizes.querySelector('input:checked') : null
      return input ? input.value : sizes ? null : 'one'
    }

    var inBag = function () {
      return bag.some(function (item) { return item.slug === product.slug && item.size === chosen() })
    }

    var setState = function (state) {
      buttons.forEach(function (button) { button.dataset.state = state })
    }

    var settle = function () {
      var ready = chosen() !== null
      buttons.forEach(function (button) {
        if (ready) button.removeAttribute('aria-disabled')
        else button.setAttribute('aria-disabled', 'true')
      })
      if (hint) hint.textContent = ready ? '' : needText
      // A single piece can only be in the bag once.
      setState(ready && product.kind === 'one_of_one' && inBag() ? 'in' : 'idle')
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
        if (button.dataset.state !== 'idle') return

        setState('busy')
        // The real bag will answer here; for now the wait is only acted out.
        setTimeout(function () {
          bag.push({ name: product.name, number: product.number, price: product.price, size: chosen(), slug: product.slug })
          keep()
          setState('done')
          if (hint) hint.textContent = ''
          setTimeout(function () {
            setState(product.kind === 'one_of_one' ? 'in' : 'idle')
          }, 2200)
        }, 900)
      })
    })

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

  // Choosing a destination closes the menu (the language link leaves the page anyway).
  menu.addEventListener('click', function (event) {
    var link = event.target.closest('a')
    if (!link || link.hasAttribute('hreflang')) return
    if (link.getAttribute('href') === '#') event.preventDefault() // not built yet
    close(false)
  })
})()
