/*
 * ONE OFF & LACE — the store preview: the header, the menu, and sections that reveal
 * themselves once.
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
