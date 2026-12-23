/*
 * ONE OFF & LACE — the bag, the checkout and the account of the store preview.
 *
 * What is real here and what is acted out:
 *
 *   The bag is real in shape. A line is a snapshot of the piece (cart-view.js). The
 *   bag talks to a "keeper" with two methods, load() and save(lines). In this preview
 *   the keeper is this browser's localStorage: the bag of a guest. Later a second
 *   keeper holds the bag of a signed-in customer on the server, and merge() joins the
 *   two when she signs in. add() already answers through a promise, because in M4 it
 *   will ask the server to reserve the piece before saying yes.
 *
 *   Nothing else is kept. Contact details, addresses and anything about payment are
 *   never written to localStorage. There are no card fields on this site at all: card
 *   details will be typed on the payment provider's own page. The last example order
 *   is held for the visit only (sessionStorage), to draw the confirmation page.
 *
 *   Signing in is acted out: one flag for the visit. Passwords are never read here.
 *   The real one is a server session in an HttpOnly, Secure, SameSite cookie.
 */
;(function () {
  'use strict'

  var view = window.OOLCartView
  var page = document.documentElement
  var lang = page.lang === 'en' ? 'en' : 'he'
  var root = page.dataset.root || ''
  var base = page.dataset.base || ''
  var demo = window.OOLDemo || null
  var text = {}
  try {
    text = JSON.parse(document.getElementById('shop-text').textContent)
  } catch (_error) {
    return
  }
  var s = text.cart
  var ui = text.ui

  // ── The bag ────────────────────────────────────────────────────────────────
  var CART_KEY = 'ool-cart-v1'

  /** Trusts nothing that was stored: a line is rebuilt field by field, or dropped. */
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.size !== 'string') return null
    var price = Number(raw.price)
    if (!(price >= 0) || !raw.names || typeof raw.names.he !== 'string') return null
    var max = Math.max(1, Math.floor(Number(raw.max) || 1))
    var was = Number(raw.was)
    return {
      colors: raw.colors && typeof raw.colors.he === 'string' ? { en: String(raw.colors.en || raw.colors.he), he: raw.colors.he } : null,
      id: raw.id,
      image: String(raw.image || '').replace(/[^a-z0-9-]/g, ''),
      kind: String(raw.kind || 'regular'),
      max: max,
      names: { en: String(raw.names.en || raw.names.he), he: raw.names.he },
      number: Math.floor(Number(raw.number) || 0),
      path: typeof raw.path === 'string' && /^[a-z0-9/-]+\/$/.test(raw.path) ? raw.path : null,
      price: price,
      qty: Math.min(max, Math.max(1, Math.floor(Number(raw.qty) || 1))),
      size: raw.size,
      type: String(raw.type || ''),
      unavailable: raw.unavailable === true,
      was: was > price ? was : null,
    }
  }

  /** The bag of a guest: kept in this browser. */
  function browserKeeper(key) {
    return {
      load: function () {
        try {
          var saved = JSON.parse(localStorage.getItem(key))
          return saved && saved.v === 1 && Array.isArray(saved.lines) ? saved.lines : []
        } catch (_error) {
          return []
        }
      },
      save: function (lines) {
        try {
          localStorage.setItem(key, JSON.stringify({ lines: lines, v: 1 }))
        } catch (_error) {
          /* private browsing: the bag lasts for this page */
        }
      },
    }
  }

  /**
   * Joins the bag of a guest with the bag of her account after she signs in. A piece in
   * both stays once; a quantity never passes what exists.
   */
  function merge(guest, member) {
    var joined = member.map(clean).filter(Boolean)
    guest.map(clean).filter(Boolean).forEach(function (line) {
      var same = joined.filter(function (other) {
        return view.keyOf(other) === view.keyOf(line)
      })[0]
      if (same) same.qty = Math.min(same.max, Math.max(same.qty, line.qty))
      else joined.push(line)
    })
    return joined
  }

  function createCart(keeper) {
    var lines = keeper.load().map(clean).filter(Boolean)
    var listeners = []

    function find(id, size) {
      return lines.filter(function (line) {
        return line.id === id && line.size === size
      })[0]
    }

    function changed() {
      keeper.save(lines)
      listeners.forEach(function (listener) {
        listener()
      })
    }

    return {
      /**
       * Adds one. Answers { ok, line } or { ok: false, reason: 'full' } when every one
       * that exists is already in the bag — a single piece can be added once.
       */
      add: function (snapshot) {
        var line = clean(snapshot)
        if (!line) return Promise.resolve({ ok: false, reason: 'invalid' })
        var same = find(line.id, line.size)
        if (same && same.qty >= same.max) return Promise.resolve({ line: same, ok: false, reason: 'full' })
        // M4: the server reserves the piece here, and only then is it added.
        if (same) {
          same.qty += 1
        } else {
          line.qty = 1
          lines.push(line)
        }
        changed()
        return Promise.resolve({ line: same || line, ok: true })
      },
      clear: function () {
        lines = []
        changed()
      },
      find: find,
      /** True when no more of this piece in this size can be added. */
      full: function (id, size) {
        var line = find(id, size)
        return Boolean(line && line.qty >= line.max)
      },
      lines: function () {
        return lines.slice()
      },
      /** Reads the bag again, after another tab changed it. */
      reload: function () {
        lines = keeper.load().map(clean).filter(Boolean)
        listeners.forEach(function (listener) {
          listener()
        })
      },
      remove: function (key) {
        lines = lines.filter(function (line) {
          return view.keyOf(line) !== key
        })
        changed()
      },
      replace: function (next) {
        lines = next.map(clean).filter(Boolean)
        changed()
      },
      setQty: function (key, qty) {
        lines.forEach(function (line) {
          if (view.keyOf(line) === key) line.qty = Math.min(line.max, Math.max(1, qty))
        })
        changed()
      },
      subscribe: function (listener) {
        listeners.push(listener)
      },
    }
  }

  var cart = createCart(browserKeeper(CART_KEY))

  window.addEventListener('storage', function (event) {
    if (event.key === CART_KEY) cart.reload()
  })

  // ── The acted-out sign-in of the preview ───────────────────────────────────
  var MEMBER_KEY = 'ool-demo-member'

  function isMember() {
    try {
      return sessionStorage.getItem(MEMBER_KEY) === '1'
    } catch (_error) {
      return false
    }
  }

  function setMember(on) {
    try {
      if (on) sessionStorage.setItem(MEMBER_KEY, '1')
      else sessionStorage.removeItem(MEMBER_KEY)
    } catch (_error) {
      /* nothing to remember */
    }
  }

  // ── Review links: ?demo=<bag>, ?as=member|guest, ?bag=open ──────────────────
  var params = new URLSearchParams(location.search)
  var openOnLoad = params.get('bag') === 'open'
  if (demo && params.has('demo') && demo.carts[params.get('demo')]) cart.replace(demo.carts[params.get('demo')])
  if (params.get('as') === 'member') setMember(true)
  if (params.get('as') === 'guest') setMember(false)
  var next = params.get('next') === 'checkout' ? 'checkout' : ''
  if (params.has('demo') || params.has('as') || params.has('bag')) {
    params.delete('demo')
    params.delete('as')
    params.delete('bag')
    var rest = params.toString()
    history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash)
  }

  // ── Small helpers ──────────────────────────────────────────────────────────
  function all(selector, within) {
    return Array.prototype.slice.call((within || document).querySelectorAll(selector))
  }

  function button(label, cls, href, attrs) {
    var inner = '<span class="btn__label"><span>' + view.esc(label) + '</span><span aria-hidden="true">' + view.esc(label) + '</span></span><span aria-hidden="true" class="btn__arrow"></span>'
    return href ? '<a class="btn ' + cls + '" href="' + href + '"' + (attrs || '') + '>' + inner + '</a>' : '<button class="btn ' + cls + '" type="button"' + (attrs || '') + '>' + inner + '</button>'
  }

  function pieces(lines) {
    return lines.reduce(function (sum, line) {
      return sum + line.qty
    }, 0)
  }

  // Links that lead nowhere yet stay where they are.
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href="#"]')
    if (link) event.preventDefault()
  })

  all('[data-account]').forEach(function (link) {
    if (isMember()) link.href = root + 'account/'
  })

  // ── The lines of a bag, wherever they are drawn ────────────────────────────
  /** Quantity and remove, for a container that holds lines. `say` announces the change. */
  function bindLines(container, say) {
    container.addEventListener('click', function (event) {
      var item = event.target.closest('[data-line]')
      if (!item) return
      var key = item.dataset.line
      var line = cart.lines().filter(function (candidate) {
        return view.keyOf(candidate) === key
      })[0]
      if (!line) return

      var step = event.target.closest('[data-qty]')
      if (step) {
        var way = step.dataset.qty
        cart.setQty(key, line.qty + Number(way))
        // The line was drawn again: give the focus back to where it was.
        var again = container.querySelector('[data-line="' + CSS.escape(key) + '"] [data-qty="' + way + '"]')
        if (again && again.disabled) again = container.querySelector('[data-line="' + CSS.escape(key) + '"] [data-qty]:not(:disabled)')
        if (again) again.focus()
        return
      }

      if (event.target.closest('[data-remove]')) {
        var index = all('[data-line]', container).indexOf(item)
        cart.remove(key)
        say(view.fill(ui.removed, { name: line.names[lang] }))
        var left = all('[data-line] [data-remove]', container)
        var target = left[Math.min(index, left.length - 1)] || container.querySelector('a, button')
        if (target) target.focus()
      }
    })
  }

  // ── The header ─────────────────────────────────────────────────────────────
  var opener = document.querySelector('[data-bag-open]')
  var number = document.querySelector('[data-bag-number]')

  function drawHeader() {
    var count = pieces(cart.lines())
    if (number) number.textContent = String(count)
    if (opener) {
      opener.setAttribute('aria-label', view.fill(ui.bagAria, { count: count === 0 ? ui.emptyBag : view.countLabel(count, s) }))
      opener.classList.toggle('has-items', count > 0)
    }
  }

  // ── The bag as a drawer ────────────────────────────────────────────────────
  var bag = document.querySelector('[data-bag]')
  var bagBody = bag && bag.querySelector('[data-bag-body]')
  var bagFoot = bag && bag.querySelector('[data-bag-foot]')
  var bagCount = bag && bag.querySelector('[data-bag-count]')
  var bagLive = bag && bag.querySelector('[data-bag-live]')
  var BAG_STATE = 'bag-open'
  var bagClosing = null
  // On the bag page and at the checkout the bag is already in front of her.
  var bagIsPage = Boolean(document.querySelector('[data-cart-page], [data-checkout]'))
  var canDrawer = Boolean(bag && typeof bag.showModal === 'function' && !bagIsPage)

  function drawBag(fresh) {
    if (!bag) return
    var lines = cart.lines()
    var sum = view.totals(lines)
    bagCount.textContent = lines.length ? view.countLabel(pieces(lines), s) : ''
    bagBody.innerHTML = lines.length
      ? view.linesHTML(lines, s, lang, base, root, 'edit') + '<p class="bag__more"><a class="bag__full" href="' + root + 'cart/">' + view.esc(ui.fullCart) + '</a></p>'
      : view.emptyHTML(s, root)
    bagFoot.hidden = lines.length === 0
    // Four things and no more: what it comes to, a word about shipping, the way to
    // pay, and the way back to the store.
    bagFoot.innerHTML = lines.length
      ? view.sumsHTML(sum, s, 'bag') +
        (sum.blocked ? view.blockedHTML(s) : button(ui.checkout, 'btn--primary btn--xl btn--wide', root + 'checkout/', ' data-bag-checkout')) +
        '<button class="link bag__keep" data-bag-close type="button"><span>' + view.esc(ui.keepShopping) + '</span><i aria-hidden="true"></i></button>'
      : ''
    if (fresh) {
      var arrived = bagBody.querySelector('[data-line="' + CSS.escape(fresh) + '"]')
      if (arrived) arrived.classList.add('is-new')
    }
  }

  function finishBag() {
    clearTimeout(bagClosing)
    bag.classList.remove('is-closing')
    if (bag.open) bag.close()
    if (opener) opener.setAttribute('aria-expanded', 'false')
  }

  /** Fades out briefly, then closes. `fromHistory` is true when Back was pressed. */
  function closeBag(fromHistory) {
    if (!bag || !bag.open || bag.classList.contains('is-closing')) return
    bag.classList.add('is-closing')
    bagClosing = setTimeout(finishBag, 220)
    if (!fromHistory && history.state && history.state.overlay === BAG_STATE) history.back()
  }

  /** Opens the bag. `fresh` is the line that has just been added, to greet it. */
  function openBag(fresh) {
    if (!canDrawer) {
      location.href = root + 'cart/'
      return
    }
    drawBag(fresh)
    if (bag.open) return
    bag.classList.remove('is-closing')
    bag.showModal() // the browser keeps focus inside and closes on Escape
    if (opener) opener.setAttribute('aria-expanded', 'true')
    // So the phone's Back button closes the bag instead of leaving the page.
    history.pushState({ overlay: BAG_STATE }, '')
  }

  if (bag) {
    bindLines(bagBody, function (message) {
      bagLive.textContent = message
    })

    bag.addEventListener('click', function (event) {
      if (event.target.closest('[data-bag-close]')) {
        closeBag(false)
        return
      }
      var link = event.target.closest('a')
      if (link) {
        var href = link.getAttribute('href')
        if (href.indexOf('#') !== -1 && link.pathname === location.pathname) {
          closeBag(false) // a place on this page
        } else if (href !== '#') {
          // Another page takes the place of the open bag in the history, so that Back
          // returns to the page as it was, not to an open bag.
          event.preventDefault()
          finishBag()
          location.replace(link.href)
        }
        return
      }
      // A press beside the bag closes it.
      if (event.target === bag) {
        var box = bag.getBoundingClientRect()
        var inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom
        if (!inside) closeBag(false)
      }
    })

    // Escape: our own close, so the history entry is tidied too.
    bag.addEventListener('cancel', function (event) {
      event.preventDefault()
      closeBag(false)
    })

    window.addEventListener('popstate', function () {
      if (bag.open) closeBag(true)
    })
  }

  if (opener && canDrawer) {
    opener.setAttribute('aria-haspopup', 'dialog')
    opener.setAttribute('aria-controls', 'bag')
    opener.setAttribute('aria-expanded', 'false')
    opener.addEventListener('click', function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return
      event.preventDefault()
      openBag()
    })
  }

  /** The small answer of the header when a piece arrives. */
  function greet() {
    if (!opener) return
    opener.classList.remove('is-greeting')
    void opener.offsetWidth
    opener.classList.add('is-greeting')
  }

  // ── The bag as a page ──────────────────────────────────────────────────────
  var cartPage = document.querySelector('[data-cart-page]')
  var cartLines = cartPage && cartPage.querySelector('[data-cart-lines]')

  function drawCartPage() {
    if (!cartPage) return
    var lines = cart.lines()
    var sum = view.totals(lines)
    var side = cartPage.querySelector('[data-cart-side]')
    cartPage.querySelector('[data-cart-count]').textContent = lines.length ? view.countLabel(pieces(lines), s) : ''
    cartPage.classList.toggle('is-empty', lines.length === 0)
    cartLines.innerHTML = lines.length ? view.linesHTML(lines, s, lang, base, root, 'edit') : view.emptyHTML(s, root)
    side.hidden = lines.length === 0
    cartPage.querySelector('[data-cart-sums]').innerHTML = view.sumsHTML(sum, s, 'bag')
    cartPage.querySelector('[data-cart-go]').innerHTML =
      (sum.blocked ? view.blockedHTML(s) : button(ui.checkout, 'btn--primary btn--xl btn--wide', root + 'checkout/', ' data-cart-checkout')) +
      '<a class="link" href="' + root + 'collection/new/"><span>' + view.esc(ui.keepShopping) + '</span><i aria-hidden="true"></i></a>'
  }

  if (cartPage) {
    var cartLive = document.createElement('p')
    cartLive.className = 'sr'
    cartLive.setAttribute('aria-live', 'polite')
    cartPage.appendChild(cartLive)
    bindLines(cartLines, function (message) {
      cartLive.textContent = message
    })
  }

  // ── Forms: kind about mistakes ─────────────────────────────────────────────
  // Nothing is marked before it was touched. A field is checked when it is left with
  // something in it, again on every keystroke once it was marked (so the mark leaves
  // the moment it is right), and all of them when the form is sent.
  var rules = {
    choice: function (field) {
      return field.querySelector('input:checked') ? '' : 'required'
    },
    email: function (field) {
      var value = field.value.trim()
      return value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'bad'
    },
    min8: function (field) {
      return field.value.length === 0 || field.value.length >= 8 ? '' : 'bad'
    },
    phone: function (field) {
      var value = field.value.replace(/[\s\-().]/g, '')
      return value === '' || /^(?:\+972|0)(?:[23489]\d{7}|[57]\d{8})$/.test(value) ? '' : 'bad'
    },
    postal: function (field) {
      var value = field.value.trim()
      return value === '' || /^\d{7}$/.test(value) ? '' : 'bad'
    },
    required: function (field) {
      return (field.type === 'password' ? field.value : field.value.trim()) !== '' ? '' : 'required'
    },
  }

  function problem(field) {
    var names = (field.dataset.rules || '').split(' ').filter(Boolean)
    for (var i = 0; i < names.length; i += 1) {
      var code = rules[names[i]] ? rules[names[i]](field) : ''
      if (code) return field.dataset['msg' + code.charAt(0).toUpperCase() + code.slice(1)] || ' '
    }
    return ''
  }

  function mark(field, message) {
    var wrap = field.closest('[data-field]') || field
    var note = wrap.querySelector('.field__error')
    wrap.classList.toggle('is-bad', Boolean(message))
    if (field.matches('input, select, textarea')) {
      if (message) field.setAttribute('aria-invalid', 'true')
      else field.removeAttribute('aria-invalid')
    }
    if (note) {
      note.textContent = message || ''
      note.hidden = !message
    }
  }

  function fieldsOf(form) {
    return all('[data-rules]', form).filter(function (field) {
      return !field.disabled && !field.closest('[hidden]')
    })
  }

  function attachForm(form, onValid) {
    var status = form.querySelector('[data-form-status]')
    form.noValidate = true // our own, gentler messages
    all('button[type="submit"]', form).forEach(function (submit) {
      submit.disabled = false
    })

    form.addEventListener('focusout', function (event) {
      var field = event.target.closest('[data-rules]')
      if (!field || field.matches('fieldset')) return
      var wrap = field.closest('[data-field]')
      if (field.value !== '' || (wrap && wrap.classList.contains('is-bad'))) mark(field, problem(field))
    })

    var recheck = function (event) {
      var field = event.target.closest('[data-rules]')
      if (!field) return
      var wrap = field.closest('[data-field]') || field
      if (wrap.classList.contains('is-bad')) mark(field, problem(field))
      if (status && status.textContent) {
        var left = fieldsOf(form).filter(problem).length
        status.textContent = left === 0 ? '' : left === 1 ? ui.fixOne : view.fill(ui.fixMany, { n: left })
      }
    }
    form.addEventListener('input', recheck)
    form.addEventListener('change', recheck)

    form.addEventListener('submit', function (event) {
      event.preventDefault()
      var bad = fieldsOf(form).filter(function (field) {
        var message = problem(field)
        mark(field, message)
        return Boolean(message)
      })
      if (bad.length) {
        if (status) status.textContent = bad.length === 1 ? ui.fixOne : view.fill(ui.fixMany, { n: bad.length })
        var first = bad[0].matches('fieldset') ? bad[0].querySelector('input') : bad[0]
        if (first) first.focus()
        return
      }
      if (status) status.textContent = ''
      onValid(form)
    })
  }

  // ── Checkout ───────────────────────────────────────────────────────────────
  var checkout = document.querySelector('[data-checkout]')
  var ORDER_KEY = 'ool-demo-order'

  function setupCheckout() {
    var form = checkout.querySelector('[data-co-form]')
    var main = checkout.querySelector('[data-co-main]')
    var gate = checkout.querySelector('[data-co-gate]')
    var summary = checkout.querySelector('[data-co-summary]')
    var submit = checkout.querySelector('[data-co-submit]')
    var who = checkout.querySelector('[data-co-who]')
    var pointCity = checkout.querySelector('[data-point-city]')
    var points = checkout.querySelector('[data-points]')
    var value = function (id) {
      return form.querySelector('#' + id).value.trim()
    }

    function mode() {
      return form.querySelector('[data-mode]:checked')
    }

    function draw() {
      var lines = cart.lines()
      var sum = view.totals(lines, Number(mode().dataset.price))
      // Nothing that cannot be bought reaches the payment.
      var stop = lines.length === 0 ? ui.gateEmpty : sum.blocked ? ui.gateBlocked : ''
      main.hidden = Boolean(stop)
      gate.hidden = !stop
      gate.innerHTML = stop
        ? '<p role="alert">' + view.esc(stop) + '</p>' + (lines.length === 0 ? button(s.toCollection, 'btn--primary btn--xl', root + 'collection/new/') : button(ui.toCart, 'btn--primary btn--xl', root + 'cart/'))
        : ''
      if (stop) return
      checkout.querySelector('[data-co-lines]').innerHTML = view.linesHTML(lines, s, lang, base, root, 'read')
      checkout.querySelector('[data-co-sums]').innerHTML = view.sumsHTML(sum, s, 'order')
      checkout.querySelector('[data-co-final]').innerHTML = view.sumsHTML(sum, s, 'order')
      checkout.querySelector('[data-co-top]').innerHTML = view.money(sum.total)
    }

    function showMode() {
      var chosen = mode().value
      all('[data-for]', form).forEach(function (section) {
        section.hidden = section.dataset.for !== chosen
      })
      draw()
    }

    function drawWho() {
      if (!isMember() || !demo) return
      var member = demo.member
      var fillIn = { apartment: member.address.apartment, city: member.address.city[lang], email: member.email, 'first-name': member.firstName[lang], 'house-number': member.address.number, 'last-name': member.lastName[lang], phone: member.phone, postal: member.address.postal, street: member.address.street[lang] }
      Object.keys(fillIn).forEach(function (id) {
        var field = form.querySelector('#' + id)
        if (field && field.value === '') field.value = fillIn[id]
      })
      who.innerHTML = '<span>' + view.esc(view.fill(ui.memberAs, { name: member.firstName[lang] + ' ' + member.lastName[lang] })) + '</span> <button class="textbtn" data-co-signout type="button">' + view.esc(text.checkout.notYou) + '</button>'
    }

    who.addEventListener('click', function (event) {
      if (!event.target.closest('[data-co-signout]')) return
      setMember(false)
      form.reset()
      who.innerHTML = '<span>' + view.esc(text.checkout.guest) + '</span> <a href="' + root + 'account/login/?next=checkout">' + view.esc(text.checkout.haveAccount) + '</a>'
      showMode()
    })

    all('[data-mode]', form).forEach(function (input) {
      input.addEventListener('change', showMode)
    })

    // Example pickup points, by city.
    if (pointCity && points && demo) {
      pointCity.addEventListener('change', function () {
        var group = demo.points[Number(pointCity.value)]
        points.hidden = !group || pointCity.value === ''
        points.querySelector('[data-points-list]').innerHTML = group && pointCity.value !== ''
          ? group.points
              .map(function (point, i) {
                return '<label class="opt"><input name="point" type="radio" value="' + i + '" /><span class="opt__text"><span class="opt__name">' + view.esc(point[lang]) + '</span></span></label>'
              })
              .join('')
          : ''
        mark(points, '')
      })
    }

    // On a phone the order folds away above the form; beside the form it stays open.
    if (window.matchMedia('(max-width: 900px)').matches) summary.open = false

    attachForm(form, function () {
      var lines = cart.lines()
      var sum = view.totals(lines, Number(mode().dataset.price))
      if (lines.length === 0 || sum.blocked) {
        draw()
        return
      }
      var chosen = mode().value
      var place = ''
      if (chosen === 'home') place = value('street') + ' ' + value('house-number') + ', ' + value('city')
      if (chosen === 'point') {
        var picked = points.querySelector('input:checked')
        var label = picked && picked.closest('label').querySelector('.opt__name')
        place = (label ? label.textContent : '') + ', ' + pointCity.options[pointCity.selectedIndex].text
      }

      submit.disabled = true
      submit.classList.add('is-busy')
      submit.querySelector('.btn__label').innerHTML = '<span>' + view.esc(ui.processing) + '</span>'

      // The payment provider answers here later; for now the wait is only acted out,
      // nothing is charged and no order exists anywhere.
      setTimeout(function () {
        try {
          sessionStorage.setItem(ORDER_KEY, JSON.stringify({ firstName: value('first-name'), lines: lines, mode: chosen, place: place, shipping: sum.shipping }))
        } catch (_error) {
          /* the confirmation page then shows its example */
        }
        cart.clear()
        location.href = root + 'order-confirmation/'
      }, 700)
    })

    drawWho()
    showMode()
    cart.subscribe(draw)
  }

  // ── The order confirmation ─────────────────────────────────────────────────
  function setupConfirmation(done) {
    var save = done.querySelector('[data-done-save]')
    var order = null
    try {
      order = JSON.parse(sessionStorage.getItem(ORDER_KEY))
    } catch (_error) {
      order = null
    }

    if (order && Array.isArray(order.lines)) {
      var lines = order.lines.map(clean).filter(Boolean)
      var modeText = text.checkout.modes[order.mode]
      var title = done.querySelector('[data-done-title]')
      title.textContent = order.firstName ? view.fill(text.confirmation.thanksName, { name: order.firstName }) : text.confirmation.title
      done.querySelector('[data-done-lines]').innerHTML = view.linesHTML(lines, s, lang, base, root, 'read')
      done.querySelector('[data-done-sums]').innerHTML = view.sumsHTML(view.totals(lines, Number(order.shipping) || 0), s, 'order')
      done.querySelector('[data-done-delivery]').innerHTML = view.esc(modeText ? modeText.name : '') + (order.place ? '<br />' + view.esc(order.place) : '')
      done.querySelector('[data-done-steps]').innerHTML = (order.mode === 'studio' ? text.confirmation.stepsStudio : text.confirmation.steps)
        .map(function (step) {
          return '<li>' + view.esc(step) + '</li>'
        })
        .join('')
    }

    // Offered to a guest only, and easy to decline.
    if (save) {
      if (isMember()) save.hidden = true
      var dismiss = save.querySelector('[data-done-dismiss]')
      if (dismiss) {
        dismiss.addEventListener('click', function () {
          save.hidden = true
        })
      }
    }
  }

  // ── Account (interface only) ───────────────────────────────────────────────
  function setupAccount() {
    all('[data-guest]').forEach(function (link) {
      if (next) link.href = root + 'checkout/'
    })

    all('[data-signout]').forEach(function (signOut) {
      signOut.addEventListener('click', function () {
        setMember(false)
        location.href = root + 'account/login/'
      })
    })

    // "Order details" opens that order in the list below, and goes to it.
    all('[data-open-order]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        var target = document.getElementById(link.getAttribute('href').slice(1))
        if (!target) return
        event.preventDefault()
        target.open = true
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        target.querySelector('summary').focus({ preventScroll: true })
      })
    })

    var list = document.querySelector('[data-addrs]')
    var addrForm = document.querySelector('[data-addr-form]')
    var editing = null

    function addrText(card) {
      var d = card.dataset
      var word = list.dataset.apartmentWord
      card.querySelector('[data-addr-label]').textContent = d.label || list.dataset.labelWord
      card.querySelector('[data-addr-text]').innerHTML = view.esc(d.street + ' ' + d.number + (d.apartment ? ', ' + word + ' ' + d.apartment : '')) + '<br />' + view.esc(d.city + (d.postal ? ' ' + d.postal : ''))
    }

    function setDefault(card) {
      all('[data-addr]', list).forEach(function (other) {
        other.querySelector('[data-addr-tag]').hidden = other !== card
        other.querySelector('[data-addr-default]').hidden = other === card
      })
    }

    function formTitle() {
      var title = addrForm.querySelector('[data-addr-form-title]')
      title.textContent = editing ? title.dataset.edit : title.dataset.add
    }

    if (list && addrForm) {
      var template = list.querySelector('[data-addr]') ? list.querySelector('[data-addr]').cloneNode(true) : null
      var inputs = { label: '#address-label', apartment: '#apartment', city: '#city', number: '#house-number', postal: '#postal', street: '#street' }

      list.addEventListener('click', function (event) {
        var card = event.target.closest('[data-addr]')
        if (!card) return
        var ask = card.querySelector('[data-addr-ask]')
        if (event.target.closest('[data-addr-edit]')) {
          editing = card
          Object.keys(inputs).forEach(function (key) {
            addrForm.querySelector(inputs[key]).value = card.dataset[key] || ''
          })
          formTitle()
          addrForm.open = true
          addrForm.querySelector('#street').focus()
        } else if (event.target.closest('[data-addr-default]')) {
          setDefault(card)
        } else if (event.target.closest('[data-addr-delete]')) {
          ask.hidden = false
          ask.querySelector('[data-addr-no]').focus()
        } else if (event.target.closest('[data-addr-no]')) {
          ask.hidden = true
          card.querySelector('[data-addr-delete]').focus()
        } else if (event.target.closest('[data-addr-yes]')) {
          var wasDefault = !card.querySelector('[data-addr-tag]').hidden
          if (editing === card) editing = null
          card.remove()
          var first = list.querySelector('[data-addr]')
          if (wasDefault && first) setDefault(first)
          ;(first ? first.querySelector('[data-addr-edit]') : addrForm.querySelector('summary')).focus()
        }
      })

      addrForm.addEventListener('toggle', function () {
        if (!addrForm.open) {
          editing = null
          addrForm.querySelector('form').reset()
          formTitle()
        }
      })

      attachForm(addrForm.querySelector('form'), function (form) {
        var card = editing
        if (!card && template) {
          card = template.cloneNode(true)
          card.querySelector('[data-addr-ask]').hidden = true
          list.appendChild(card)
          if (all('[data-addr]', list).length === 1) setDefault(card)
          else {
            card.querySelector('[data-addr-tag]').hidden = true
            card.querySelector('[data-addr-default]').hidden = false
          }
        }
        if (!card) return
        Object.keys(inputs).forEach(function (key) {
          card.dataset[key] = form.querySelector(inputs[key]).value.trim()
        })
        addrText(card)
        addrForm.open = false
        card.querySelector('[data-addr-edit]').focus()
      })
    }

    all('[data-auth]').forEach(function (form) {
      var kind = form.dataset.auth
      if (kind === 'address') return
      attachForm(form, function () {
        var done = form.querySelector('[data-form-done]')
        if (kind === 'login' || kind === 'register') {
          // The server signs her in here later. The preview only remembers, for this
          // visit, that the example account is open. The password is not read.
          setMember(true)
          location.href = root + (next ? 'checkout/' : 'account/')
        } else if (kind === 'details') {
          // What she sees above the form follows what she typed.
          all('[data-who]').forEach(function (shown) {
            shown.textContent = shown.dataset.who
              .split(' ')
              .map(function (id) {
                return form.querySelector('#' + id).value.trim()
              })
              .join(' ')
          })
          var note = document.querySelector('[data-who-done]')
          note.textContent = ui.saved
          note.hidden = false
          document.querySelector('[data-who-form]').open = false
        } else if (done) {
          done.textContent = ui.sent
          done.hidden = false
        }
      })
    })
  }

  // ── Start ──────────────────────────────────────────────────────────────────
  function drawAll() {
    drawHeader()
    if (bag && bag.open) drawBag()
    drawCartPage()
  }

  cart.subscribe(drawAll)
  drawAll()

  if (checkout) setupCheckout()
  var done = document.querySelector('[data-confirmation]')
  if (done) setupConfirmation(done)
  setupAccount()

  if (openOnLoad && canDrawer) openBag()

  // What the product page (store.js) and the tests use.
  window.OOLShop = { cart: cart, greet: greet, merge: merge, openBag: openBag }
})()
