/*
 * ONE OFF & LACE — how a bag is drawn and added up.
 *
 * Pure functions: no page, no storage. The browser uses them to draw the bag, and the
 * build script uses the very same ones to write the example states into the preview,
 * so what is reviewed and what runs are one thing.
 *
 * A line of the bag is a snapshot taken when the piece was added:
 *   id (the product's slug), path, number, kind, type, names {he, en}, colors {he, en},
 *   size, price, was (the price before a sale, or null), image, max, qty
 * `max` is how many of that size exist: 1 for a single piece. `unavailable` is set when
 * the piece stopped being available while it waited in the bag.
 */
;(function (root) {
  'use strict'

  var esc = function (text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  }
  var fill = function (template, values) {
    return template.replace(/\{(\w+)\}/g, function (match, key) {
      return key in values ? String(values[key]) : match
    })
  }
  var money = function (amount) {
    return '<bdi>₪ ' + Number(amount).toLocaleString('en-US') + '</bdi>'
  }
  var pad = function (number) {
    return String(number).padStart(3, '0')
  }
  var keyOf = function (line) {
    return line.id + '|' + line.size
  }

  /** What the bag comes to. Pieces that are no longer available are never counted. */
  function totals(lines, shipping) {
    var subtotal = 0
    var count = 0
    var blocked = false
    lines.forEach(function (line) {
      if (line.unavailable) {
        blocked = true
        return
      }
      subtotal += line.price * line.qty
      count += line.qty
    })
    var ship = typeof shipping === 'number' ? shipping : null
    return { blocked: blocked, count: count, shipping: ship, subtotal: subtotal, total: subtotal + (ship || 0) }
  }

  function countLabel(count, s) {
    return count === 1 ? s.oneItem : fill(s.items, { n: count })
  }

  function sizeLabel(line, s) {
    return line.size === 'one' ? s.oneSize : s.size + ' ' + line.size
  }

  /**
   * One line of the bag. `mode`: 'edit' (bag and bag page: quantity and remove) or
   * 'read' (checkout and confirmation: nothing to press).
   */
  function lineHTML(line, s, lang, base, home, mode) {
    var name = line.names[lang] || line.names.he
    var href = home + (line.path || 'product/' + line.id + '/')
    var status = (s.kind[line.kind] ? '<span class="card__status" dir="ltr" lang="en">' + esc(s.kind[line.kind]) + '</span>' : '') +
      (line.was ? '<span class="card__status card__status--sale" dir="ltr" lang="en">' + esc(s.sale) + '</span>' : '')
    var edit = mode === 'edit'
    var color = line.colors ? line.colors[lang] || line.colors.he : ''
    // In the bag the size and the colour each have a line of their own; where the order
    // is only read (checkout, confirmation) they share one.
    var facts = edit
      ? '<span>' + esc(sizeLabel(line, s)) + '</span>' + (color ? '<span>' + esc(color) + '</span>' : '')
      : esc([sizeLabel(line, s), color].filter(Boolean).join(' · '))
    var price = line.was
      ? '<span class="sr">' + esc(s.was) + ': </span><s class="card__was">' + money(line.was * line.qty) + '</s> <span class="sr">' + esc(s.now) + ': </span><span class="card__now">' + money(line.price * line.qty) + '</span>'
      : money(line.price * line.qty)

    var controls = ''
    if (edit) {
      // A piece that exists once has no quantity to change.
      var qty = line.max > 1 && !line.unavailable
        ? '<div class="qty" role="group" aria-label="' + esc(s.quantity) + '">' +
          '<button type="button" data-qty="-1" aria-label="' + esc(s.less) + '"' + (line.qty <= 1 ? ' disabled' : '') + '>−</button>' +
          '<span aria-live="polite">' + line.qty + '</span>' +
          '<button type="button" data-qty="1" aria-label="' + esc(s.more) + '"' + (line.qty >= line.max ? ' disabled' : '') + '>+</button></div>'
        : '<span class="line__single">' + esc(line.unavailable ? '' : line.max > 1 ? '' : s.single) + '</span>'
      controls = '<div class="line__row">' + qty + '<button class="line__remove" type="button" data-remove>' + esc(s.remove) + '</button></div>'
    } else if (line.qty > 1) {
      controls = '<p class="line__count">× ' + line.qty + '</p>'
    }

    var priceLine = line.unavailable ? '' : '<p class="line__price">' + price + '</p>'

    return '<li class="line' + (edit ? ' line--edit' : '') + (line.unavailable ? ' is-off' : '') + '" data-line="' + esc(keyOf(line)) + '">' +
      '<a class="line__img" href="' + href + '" tabindex="-1" aria-hidden="true"><img alt="" decoding="async" loading="lazy" src="' + base + 'assets/' + esc(line.image) + '-480.webp" /></a>' +
      '<div class="line__body">' +
      '<p class="line__meta">' + status + '<span class="card__no" dir="ltr">N° ' + pad(line.number) + '</span></p>' +
      '<h3 class="line__name"><a href="' + href + '">' + esc(name) + '</a></h3>' +
      '<p class="line__facts">' + facts + '</p>' +
      (line.unavailable ? '<p class="line__off" role="alert">' + esc(s.unavailable) + '</p>' : '') +
      (edit ? priceLine : '') +
      controls +
      '</div>' +
      (edit ? '' : priceLine || '<p class="line__price"></p>') +
      '</li>'
  }

  function linesHTML(lines, s, lang, base, home, mode) {
    return '<ul class="lines">' + lines.map(function (line) {
      return lineHTML(line, s, lang, base, home, mode)
    }).join('') + '</ul>'
  }

  /** An empty bag is a small moment of the brand, not an error. */
  function emptyHTML(s, home) {
    return '<div class="bag-empty">' +
      '<span class="mark mark--sign" role="img" aria-label="Sagit Agam"></span>' +
      '<p class="bag-empty__title">' + esc(s.emptyTitle) + '</p>' +
      '<a class="btn btn--primary btn--wide" href="' + home + 'collection/new/"><span class="btn__label"><span>' + esc(s.toCollection) + '</span><span aria-hidden="true">' + esc(s.toCollection) + '</span></span><span aria-hidden="true" class="btn__arrow"></span></a>' +
      '</div>'
  }

  /** The sums. `rows`: 'bag' (subtotal and a note) or 'order' (subtotal, shipping, total). */
  function sumsHTML(sum, s, rows) {
    var html = '<dl class="sums">' +
      '<div><dt>' + esc(s.subtotal) + '</dt><dd>' + money(sum.subtotal) + '</dd></div>'
    if (rows === 'order') {
      html += '<div><dt>' + esc(s.shipping) + '</dt><dd>' + (sum.shipping === null ? esc(s.shippingChoose) : sum.shipping === 0 ? esc(s.free) : money(sum.shipping)) + '</dd></div>' +
        '<div class="sums__total"><dt>' + esc(s.total) + '</dt><dd>' + money(sum.total) + '</dd></div>'
    }
    return html + '</dl>' + (rows === 'bag' ? '<p class="sums__note">' + esc(s.shippingLater) + '</p>' : '')
  }

  /** Shown instead of the way to checkout while a piece in the bag is no longer available. */
  function blockedHTML(s) {
    return '<p class="bag-blocked" role="alert">' + esc(s.unavailableFix) + '</p>'
  }

  root.OOLCartView = {
    blockedHTML: blockedHTML,
    countLabel: countLabel,
    emptyHTML: emptyHTML,
    esc: esc,
    fill: fill,
    keyOf: keyOf,
    lineHTML: lineHTML,
    linesHTML: linesHTML,
    money: money,
    sumsHTML: sumsHTML,
    totals: totals,
  }
})(typeof window !== 'undefined' ? window : globalThis)
