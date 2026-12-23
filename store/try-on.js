/*
 * ONE OFF & LACE — "see it on you", interface only.
 *
 * The photograph stays in the memory of this page: it is shown from an object URL, is
 * never uploaded, never written to localStorage or anywhere else, and is let go when it
 * is deleted, when the page is left, or after ten minutes.
 */
;(function () {
  'use strict'

  var wear = document.querySelector('[data-tryon]')
  if (!wear) return
  var form = wear.querySelector('[data-tryon-form]')
  var text = JSON.parse(wear.querySelector('[data-tryon-text]').textContent)
  var input = wear.querySelector('[data-photo]')
  var shown = wear.querySelector('[data-photo-shown]')
  var label = wear.querySelector('[data-photo-label]')
  var pick = label.textContent
  var consent = wear.querySelector('[data-consent]')
  var height = wear.querySelector('[data-height]')
  var result = wear.querySelector('[data-result]')
  var example = wear.querySelector('[data-example]')
  var url = null
  var timer = null

  function say(name, message) {
    var node = wear.querySelector('[data-' + name + '-error]')
    node.textContent = message || ''
    node.hidden = !message
  }

  function forget(message) {
    if (url) URL.revokeObjectURL(url)
    url = null
    clearTimeout(timer)
    input.value = ''
    ;[shown, wear.querySelector('[data-result-photo]')].forEach(function (image) { image.removeAttribute('src') })
    shown.hidden = true
    label.textContent = pick
    result.hidden = true
    example.hidden = false
    wear.querySelectorAll('[data-photo-remove]').forEach(function (button) { button.hidden = true })
    say('photo', message)
  }

  input.addEventListener('change', function () {
    var file = input.files[0]
    if (!file) return
    forget()
    if (['image/jpeg', 'image/png', 'image/webp'].indexOf(file.type) === -1 || file.size > 12 * 1024 * 1024) {
      say('photo', text.badPhoto)
      return
    }
    var mine = URL.createObjectURL(file)
    var probe = new Image()
    probe.onload = function () {
      url = mine
      shown.src = mine
      shown.hidden = false
      label.textContent = label.dataset.change
      wear.querySelectorAll('[data-photo-remove]').forEach(function (button) { button.hidden = false })
      timer = setTimeout(function () { forget(text.deleted) }, 10 * 60 * 1000)
    }
    probe.onerror = function () { // named a photograph, but is not one
      URL.revokeObjectURL(mine)
      say('photo', text.badPhoto)
    }
    probe.src = mine
  })

  wear.addEventListener('click', function (event) {
    if (!event.target.closest('[data-photo-remove]')) return
    forget(text.deleted)
    input.focus()
  })
  window.addEventListener('pagehide', function () { forget() })

  // Only a photograph and her consent are needed; height and size are optional.
  form.addEventListener('submit', function (event) {
    event.preventDefault()
    var tall = height.value.trim()
    var badHeight = tall !== '' && !(/^\d{3}$/.test(tall) && Number(tall) >= 130 && Number(tall) <= 210)
    say('photo', url ? '' : text.needPhoto)
    say('height', badHeight ? text.badHeight : '')
    say('consent', consent.checked ? '' : text.needConsent)
    var first = !url ? input : badHeight ? height : !consent.checked ? consent : null
    if (first) {
      first.focus()
      return
    }
    // Here the page will ask our own server, which asks the provider (src/tryon). Until
    // one is chosen and approved, it says plainly that no picture was made.
    var piece = form.querySelector('input[name="piece"]:checked')
    var image = piece.closest('label').querySelector('img')
    wear.querySelector('[data-result-photo]').src = url
    wear.querySelector('[data-result-piece]').src = image.currentSrc || image.src
    wear.querySelector('[data-result-link]').href = piece.dataset.href
    example.hidden = true
    result.hidden = false
    result.focus()
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  })

  var asked = new URLSearchParams(location.search).get('piece')
  if (asked) {
    form.querySelectorAll('input[name="piece"]').forEach(function (radio) { if (radio.value === asked) radio.checked = true })
  }
})()
