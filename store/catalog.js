/*
 * ONE OFF & LACE — finding pieces: filters, sorting, search and "My Dreams".
 *
 * Every piece is already in the page; this file only shows, hides and orders. Without
 * it a category is a plain grid with everything in it.
 */
;(function () {
  'use strict'

  var page = document.documentElement
  var lang = page.lang === 'en' ? 'en' : 'he'
  var index = window.OOLIndex || []
  var shop = window.OOLShop

  function all(selector, within) {
    return Array.prototype.slice.call((within || document).querySelectorAll(selector))
  }
  function fill(template, values) {
    return template.replace(/\{(\w+)\}/g, function (match, key) {
      return key in values ? String(values[key]) : match
    })
  }
  function textOf(selector) {
    var node = document.querySelector(selector)
    return node ? JSON.parse(node.textContent) : {}
  }

  // ── My Dreams: the hearts ──────────────────────────────────────────────────
  // A list of piece ids, nothing about the customer. Kept in this browser for a guest;
  // the list of a signed-in customer will be kept by the server behind the same calls.
  var DREAMS = 'ool-dreams-v1'
  var seeds = document.querySelector('[data-demo-dreams]')

  function dreams() {
    try {
      var saved = JSON.parse(localStorage.getItem(DREAMS))
      if (Array.isArray(saved)) return saved.filter(function (id) { return typeof id === 'string' })
    } catch (_error) {
      /* nothing kept */
    }
    return seeds ? seeds.dataset.demoDreams.split(' ') : []
  }

  function keepDreams(ids) {
    try {
      localStorage.setItem(DREAMS, JSON.stringify(ids))
    } catch (_error) {
      /* private browsing: the hearts last for this page */
    }
    drawDreams(ids)
  }

  function drawDreams(ids) {
    all('[data-dream]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(ids.indexOf(button.dataset.dream) !== -1))
    })
    all('[data-dream-item]').forEach(function (item) {
      item.hidden = ids.indexOf(item.dataset.dreamItem) === -1
    })
    all('[data-dreams-empty]').forEach(function (empty) {
      empty.hidden = ids.length > 0
    })
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-dream], [data-dream-remove], [data-dream-bag]')
    if (!button) return
    var ids = dreams()
    var id = button.dataset.dream || button.dataset.dreamRemove || button.dataset.dreamBag
    var without = ids.filter(function (other) { return other !== id })

    if (button.dataset.dream) {
      keepDreams(without.length === ids.length ? ids.concat(id) : without)
      button.classList.remove('is-beating')
      void button.offsetWidth
      button.classList.add('is-beating')
    } else if (button.dataset.dreamRemove) {
      keepDreams(without)
      var next = document.querySelector('[data-dream-item]:not([hidden]) [data-dream-remove], [data-dreams-empty]:not([hidden]) a')
      if (next) next.focus()
    } else if (shop) {
      var piece = index.filter(function (entry) { return entry.id === id })[0]
      if (!piece) return
      var size = Object.keys(piece.sizes).filter(function (name) { return piece.sizes[name] > 0 })[0]
      var line = { max: piece.sizes[size], qty: 1, size: size }
      ;['colors', 'id', 'image', 'kind', 'names', 'number', 'path', 'price', 'type', 'was'].forEach(function (key) { line[key] = piece[key] })
      shop.cart.add(line).then(function (result) {
        if (result.ok) {
          keepDreams(without)
          shop.greet()
        }
        shop.openBag(id + '|' + size)
      })
    }
  })
  drawDreams(dreams())

  // ── A category: filters, sorting, the count ────────────────────────────────
  var list = document.querySelector('[data-list]')
  if (list) {
    var words = textOf('[data-list-text]')
    var grid = list.querySelector('[data-grid]')
    var cards = all('.card', grid)
    var sort = list.querySelector('[data-sort]')
    var sheet = document.querySelector('[data-filters]')
    var chips = list.querySelector('[data-chips]')
    var opener = list.querySelector('[data-filter-open]')
    var number = list.querySelector('[data-filter-number]')
    var more = list.querySelector('[data-more]')
    var STEP = 12
    var room = STEP
    var boxes = sheet ? all('input', sheet) : []

    var picked = function () {
      var groups = {}
      boxes.forEach(function (box) {
        if (box.checked) (groups[box.name] = groups[box.name] || []).push(box.value)
      })
      return groups
    }

    // Within a group any of the values will do; across groups all must hold.
    var fits = function (card, groups) {
      return Object.keys(groups).every(function (name) {
        var has = card.dataset[name].split(' ')
        return groups[name].some(function (value) { return has.indexOf(value) !== -1 })
      })
    }

    var orders = {
      featured: function () { return 0 },
      high: function (a, b) { return b.dataset.price - a.dataset.price },
      low: function (a, b) { return a.dataset.price - b.dataset.price },
      new: function (a, b) { return b.dataset.number - a.dataset.number },
    }

    var draw = function (keepAddress) {
      var groups = picked()
      var found = cards.filter(function (card) { return fits(card, groups) })
      var sorted = found.slice().sort(orders[sort.value] || orders.featured)
      cards.forEach(function (card) { card.hidden = true })
      sorted.forEach(function (card, i) {
        card.hidden = i >= room
        grid.appendChild(card) // the order on the page is the order for the keyboard too
      })
      list.querySelector('[data-list-count]').textContent = found.length === 1 ? words.countOne : fill(words.count, { n: found.length })
      list.querySelector('[data-nothing]').hidden = found.length > 0
      more.hidden = found.length <= room

      var on = boxes.filter(function (box) { return box.checked })
      if (number) {
        number.hidden = on.length === 0
        number.textContent = String(on.length)
      }
      // What is applied is always visible above the pieces, and leaves with one press.
      chips.hidden = on.length === 0
      chips.textContent = ''
      on.forEach(function (box) {
        var chip = document.createElement('button')
        chip.type = 'button'
        chip.className = 'chip'
        chip.dataset.chip = box.name + '=' + box.value
        chip.setAttribute('aria-label', words.remove + ': ' + box.dataset.label)
        chip.textContent = box.dataset.label
        chips.appendChild(chip)
      })
      if (on.length > 1) {
        var clear = document.createElement('button')
        clear.type = 'button'
        clear.className = 'textbtn'
        clear.dataset.clear = ''
        clear.textContent = words.clear
        chips.appendChild(clear)
      }
      var apply = sheet && sheet.querySelector('[data-apply]')
      if (apply) apply.textContent = found.length === 1 ? words.applyOne : fill(words.apply, { n: found.length })

      // The choice is in the address, so it survives Back, a reload and a shared link.
      if (!keepAddress) {
        var params = new URLSearchParams()
        Object.keys(groups).forEach(function (name) { params.set(name, groups[name].join('.')) })
        if (sort.value !== 'featured') params.set('sort', sort.value)
        var query = params.toString()
        history.replaceState(history.state, '', location.pathname + (query ? '?' + query : ''))
      }
    }

    var asked = new URLSearchParams(location.search)
    boxes.forEach(function (box) {
      box.checked = (asked.get(box.name) || '').split('.').indexOf(box.value) !== -1
      box.addEventListener('change', function () { room = STEP; draw() })
    })
    if (orders[asked.get('sort')]) sort.value = asked.get('sort')
    sort.addEventListener('change', function () { draw() })
    more.addEventListener('click', function () { room += STEP; draw() })
    if (opener && sheet) {
      opener.addEventListener('click', function () { sheet.showModal() })
      sheet.addEventListener('click', function (event) {
        if (event.target === sheet) sheet.close()
      })
    }
    document.addEventListener('click', function (event) {
      var chip = event.target.closest('[data-chip]')
      if (chip) {
        boxes.forEach(function (box) { if (box.name + '=' + box.value === chip.dataset.chip) box.checked = false })
      } else if (event.target.closest('[data-clear]')) {
        boxes.forEach(function (box) { box.checked = false })
      } else return
      room = STEP
      draw()
      var target = chips.querySelector('button') || opener
      if (target && !(sheet && sheet.open)) target.focus()
    })
    draw(true)
  }

  // ── Search ─────────────────────────────────────────────────────────────────
  var find = document.querySelector('[data-find]')
  if (find) {
    var say = textOf('[data-find-text]')
    var input = find.querySelector('#q')
    var count = find.querySelector('[data-find-count]')
    var items = all('[data-find-item]', find)

    // Hebrew is written with or without geresh and maqaf; "ז׳קט", "ז'קט" and "זקט" are one.
    var plain = function (text) {
      return String(text).toLowerCase().replace(/[\u0591-\u05c7'"׳״`’־\-]/g, '').replace(/ך/g, 'כ').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ף/g, 'פ').replace(/ץ/g, 'צ').replace(/\s+/g, ' ').trim()
    }
    var categories = { bags: 'bag bags תיק תיקים', tops: 'top tops jacket jackets עליונית עליוניות זקט זקטים' }
    var hay = {}
    index.forEach(function (entry) {
      hay[entry.id] = plain([entry.names.he, entry.names.en, entry.colors.he, entry.colors.en, categories[entry.type] || '', 'n° ' + String(entry.number).padStart(3, '0'), entry.kind === 'one_of_one' ? 'one of' : entry.kind, entry.was ? 'sale מבצע' : '', entry.sold ? 'sold נמכר archive ארכיון' : ''].join(' '))
    })

    // One letter away counts too, so a slip of the finger finds the piece — but only when
    // nothing matches as written ("sale" must not bring everything that is "pale").
    var near = function (word, other) {
      if (Math.abs(word.length - other.length) > 1 || word.length < 4) return false
      var i = 0
      while (i < word.length && word[i] === other[i]) i += 1
      return word.slice(i + 1) === other.slice(i + 1) || word.slice(i) === other.slice(i + 1) || word.slice(i + 1) === other.slice(i)
    }
    var match = function (wanted, loosely) {
      return items.filter(function (item) {
        var text = hay[item.querySelector('.card').dataset.id]
        return wanted.every(function (word) {
          return text.indexOf(word) !== -1 || (loosely && text.split(' ').some(function (other) { return near(word, other) }))
        })
      })
    }

    var look = function () {
      var asked = plain(input.value)
      var wanted = asked.split(' ').filter(Boolean)
      var found = wanted.length ? match(wanted, false) : []
      if (wanted.length && !found.length) found = match(wanted, true)
      var shown = found.length ? found : items.slice(0, 3)
      items.forEach(function (item) { item.hidden = shown.indexOf(item) === -1 })
      count.textContent = !wanted.length ? say.all : !found.length ? say.none : found.length === 1 ? say.resultsOne : fill(say.results, { n: found.length })
      find.classList.toggle('is-none', wanted.length > 0 && !found.length)
      history.replaceState(history.state, '', location.pathname + (input.value.trim() ? '?q=' + encodeURIComponent(input.value.trim()) : ''))
    }
    input.value = new URLSearchParams(location.search).get('q') || ''
    input.addEventListener('input', look)
    find.querySelector('form').addEventListener('submit', function (event) {
      event.preventDefault()
      look()
    })
    look()
    if (window.matchMedia('(hover: hover)').matches) input.focus()
  }

  // ── The gift after a first order (interface only) ──────────────────────────
  var gift = document.querySelector('[data-gift]')
  if (gift) {
    var state = new URLSearchParams(location.search).get('gift')
    if (state === 'none') gift.hidden = true
    if (state === 'used') {
      gift.classList.add('is-used')
      gift.querySelector('[data-gift-used]').hidden = false
      gift.querySelector('.gift__code').hidden = true
    }
    var copy = gift.querySelector('[data-gift-copy]')
    var before = copy.textContent
    copy.addEventListener('click', function () {
      var code = gift.querySelector('[data-gift-code]')
      var done = function () {
        copy.textContent = copy.dataset.copied
        setTimeout(function () { copy.textContent = before }, 2200)
      }
      var select = function () {
        var range = document.createRange()
        range.selectNodeContents(code)
        getSelection().removeAllRanges()
        getSelection().addRange(range)
      }
      if (navigator.clipboard) navigator.clipboard.writeText(code.textContent).then(done, select)
      else select()
    })
  }

  window.OOLCatalog = { dreams: dreams, lang: lang }
})()
