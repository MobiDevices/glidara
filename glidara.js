/*! Glidara.js | Original code by Thomas Wilkerling, Copyright 2019 Nextapps GmbH | Modified by MobiDevices | Apache-2.0 */
import { downloadImage, prepareStyle, toggleAnimation, toggleDisplay, toggleListener, toggleVisibility } from './dom/helper.js'

import {
    resetInteractionState,
    resetSessionState,
    resetViewState,
    controlsDom,
    dom,
    galleryState,
    historyState,
    interactionState,
    optionState,
    uiState,
    viewState,
} from './core/state.js'

import { buildGallery, clearAllPanes, preloadPaneMedia } from './media/gallery.js'
import { disposeSlideMedia, mountImage } from './media/runtime.js'
import { autofit, disableAutofit, isZoomed, maxZoom, syncZoomControls, updateMediaViewport, updatePanel, zoomOrigin } from './interaction/viewport.js'
import { bindInteractions, closeDuration, finishDismiss, updateDismiss } from './interaction/pointer.js'

import { parseOptionValue, resolveOptionState, setupSelectors } from './options/index.js'

import { centerPane, percentFactor, positionPanes, syncPaneBuffer } from './panes/buffer.js'

import widget from './dom/template.js'

let closeTimer

const defaultSelector = '[data-glidara]'
const selectors = { gallery: defaultSelector, trigger: defaultSelector, root: null }
const half = 0.5
const zoomFactor = 0.65
const advanceDuration = 175
const extraDuration = 75
const controls = {
    close: { label: 'Close dialog', action: () => close() },
    fullscreen: { label: 'Enter fullscreen', action: fullscreen },
    autofit: { label: 'Toggle image fit', action: autofit },
    'zoom-in': { label: 'Zoom in', action: zoomIn },
    'zoom-out': { label: 'Zoom out', action: zoomOut },
    download: { label: 'Download media', action: download },
    prev: { label: 'Previous media' },
    next: { label: 'Next media' },
    page: {},
}
const controlNames = Object.keys(controls)

export function init(config) {
    config && setupSelectors(selectors, config)

    if (dom.body) {
        return
    }

    Object.assign(dom, {
        body: document.body,
        description: getOneByClass('description'),
        footer: getOneByClass('footer'),
        header: getOneByClass('header'),
        page: getOneByClass('page'),
        pageNext: getOneByClass('next'),
        pagePrev: getOneByClass('prev'),
        panes: Array.from(widget.querySelectorAll('.gld-pane')),
        slider: getOneByClass('scene'),
        spinner: getOneByClass('spinner'),
        title: getOneByClass('title'),
    })

    widget.style.setProperty('--gld-close-duration', `${closeDuration}ms`)
    dom.page.setAttribute('role', 'status')
    dom.page.setAttribute('aria-live', 'polite')
    dom.page.setAttribute('aria-atomic', 'true')

    document.addEventListener('click', dispatch, true)
    for (const name of controlNames) {
        const { action, label } = controls[name]
        if (name === 'fullscreen' && (!document.documentElement.requestFullscreen || !document.exitFullscreen)) {
            continue
        }
        if (action) {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = `gld-${name}`
            button.addEventListener('click', action, true)
            dom.header.appendChild(button)
            controlsDom[name] = button
        }
        if (label) {
            controlsDom[name].setAttribute('aria-label', label)
        }
    }

    dom.pagePrev.addEventListener('click', prev, true)
    dom.pageNext.addEventListener('click', next, true)

    const track = getOneByClass('track')

    if ('onscrollend' in track) {
        dom.track = track
        track.classList.add('scrollable')
        track.addEventListener(
            'scroll',
            () => {
                if (interactionState.wheelTimer && !interactionState.first) {
                    clearTimeout(interactionState.wheelTimer)
                    interactionState.wheelTimer = 0
                    interactionState.scrolling = true
                }
            },
            true,
        )
        track.addEventListener(
            'scrollend',
            () => {
                uiState.wheelTail = null
                interactionState.verticalSample = null
                if (interactionState.scrolling) {
                    finishSwipe(true)
                }
                centerTrack(track)
            },
            true,
        )
    }

    bindInteractions(track, { autohide, close, menu, swipe, finishSwipe, pinch, finishPinch, zoom })
    widget.addEventListener(
        'cancel',
        (event) => {
            event.preventDefault()
            close()
        },
        true,
    )
    widget.addEventListener('wheel', wheelListener, { passive: false })
    widget.addEventListener('gesturestart', gestureListener, { passive: false })
    widget.addEventListener('gesturechange', gestureListener, { passive: false })
    widget.addEventListener('gestureend', gestureListener, { passive: false })
}

function dispatch(event) {
    const target = event.target.closest(selectors.trigger)

    if (!target) {
        return
    }

    const root = selectors.root ? target.closest(selectors.root) : document
    if (!root) {
        return
    }

    const group = target.dataset.glidara
    const items = root.querySelectorAll(selectors.gallery)
    const anchors = group === undefined ? items : Array.from(items).filter((item) => item.dataset.glidara === group)
    const index = Array.prototype.indexOf.call(anchors, target)
    if (index < 0) {
        return
    }

    event.stopPropagation()
    event.preventDefault()
    show(anchors, root.dataset, index + 1)
}

function getOneByClass(classname) {
    const element = widget.querySelector(`.gld-${classname}`)

    if (Object.hasOwn(controls, classname)) {
        controlsDom[classname] = element
    }

    return element
}

function setAriaDescription(node, ids) {
    if (ids.length) {
        node.setAttribute('aria-describedby', ids.join(' '))
    } else {
        node.removeAttribute('aria-describedby')
    }
}

function isFocusableVisible(element) {
    if (!element || element.hasAttribute('disabled')) {
        return false
    }

    const computedStyle = window.getComputedStyle(element)

    return computedStyle.display !== 'none' && computedStyle.visibility !== 'hidden' && element.getClientRects().length > 0
}

function getFocusableElements() {
    return Array.from(widget.querySelectorAll('button:not([disabled])')).filter(isFocusableVisible)
}

function focusDialog() {
    const closeButton = controlsDom.close
    const nextFocus = isFocusableVisible(closeButton) ? closeButton : getFocusableElements()[0] || widget

    nextFocus.focus()
}

function trapFocus(event) {
    if (event.key !== 'Tab') {
        return false
    }

    const focusable = getFocusableElements()

    if (!focusable.length) {
        event.preventDefault()
        widget.focus()

        return true
    }

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement

    if (active === widget || !widget.contains(active)) {
        event.preventDefault()

        const fallbackTarget = event.shiftKey ? last : first

        fallbackTarget.focus()

        return true
    }

    if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()

        return true
    }

    if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()

        return true
    }

    return false
}

function syncDialogAccessibility(content) {
    if (content.title) {
        widget.setAttribute('aria-labelledby', dom.title.id)
        widget.removeAttribute('aria-label')
    } else {
        widget.removeAttribute('aria-labelledby')
        widget.setAttribute('aria-label', galleryState.gallery.alt || 'Media viewer')
    }

    setAriaDescription(widget, content.description ? [dom.description.id] : [])
}

function syncMediaAccessibility(content) {
    if (!dom.media) {
        return
    }

    const mediaLabel = galleryState.gallery.alt || content.title || 'Expanded media'
    const describedBy = []

    content.title && describedBy.push(dom.title.id)
    content.description && describedBy.push(dom.description.id)
    setAriaDescription(dom.media, describedBy)

    dom.media.alt = mediaLabel
}

function syncPageAccessibility(currentSlide, shouldShowPrev, shouldShowNext) {
    const pageLabel = galleryState.slideCount > 1 ? `Slide ${currentSlide} of ${galleryState.slideCount}` : 'Single media item'

    dom.page.setAttribute('aria-label', pageLabel)
    dom.pagePrev.disabled = !shouldShowPrev
    dom.pageNext.disabled = !shouldShowNext
}

function restoreFocus(target) {
    target && target.isConnected && typeof target.focus === 'function' && target.focus()
}

function isValidSlide(index, count) {
    return Number.isInteger(index) && index >= 1 && index <= count
}

/**
 * @param {!HTMLCollection|Array} gallery
 * @param {Object=} group
 * @param {number=} index
 */

export function show(gallery, group, index) {
    if (!gallery?.length) {
        return
    }
    index ??= group?.index ?? 1
    if (!isValidSlide(index, gallery.length)) {
        return
    }
    dom.body || init()
    const replacing = !!dom.panel
    if (replacing) {
        // Slide numbers are local to a gallery, even when the dialog stays open.
        clearGallery()
    }

    group ||= {}
    galleryState.anchors = gallery
    optionState.group = group

    if (!replacing) {
        clearTimeout(closeTimer)
        dom.body.classList.add('gld-open')
        document.dispatchEvent(new Event('glidara:toggle'))
        if (!widget.open) {
            uiState.returnFocusTo = document.activeElement
            dom.body.appendChild(widget)
            widget.showModal()
        }
        if (dom.track) {
            centerTrack(dom.track, true)
        }
    }

    updateWidgetViewport()

    Object.assign(galleryState, {
        currentSlide: index,
        slideCount: gallery.length,
    })
    setupPage(true)
    showGallery()
}

function centerTrack(track, force = false) {
    const x = (track.scrollWidth - track.clientWidth) * half
    const y = (track.scrollHeight - track.clientHeight) * half
    if (force || Math.abs(track.scrollLeft - x) > x * half || Math.abs(track.scrollTop - y) > y * half) {
        track.scrollTo(x, y)
    }
}

function applyOptions(anchor) {
    const nextOptionState = resolveOptionState(anchor, optionState.group, controlNames)
    const previousClassName = optionState.className

    Object.assign(optionState, nextOptionState)
    galleryState.gallery = buildGallery(anchor, nextOptionState.values, getTargetSize())

    if (previousClassName && previousClassName !== nextOptionState.className) {
        widget.classList.remove(previousClassName)
    }

    if (nextOptionState.className) {
        widget.classList.add(nextOptionState.className)
    }

    for (const name of controlNames) {
        if (controlsDom[name]) {
            toggleDisplay(controlsDom[name], parseOptionValue(nextOptionState.values, name, true))
        }
    }
}

function prepareAnimation() {
    const initialScale = 0.8

    dom.media.style.setProperty('opacity', 0)
    updateScroll(initialScale)
}

function getAdjacentSlide(index, offset) {
    const slide = index + offset

    if (slide >= 1 && slide <= galleryState.slideCount) {
        return slide
    }

    if (!optionState.infinite || galleryState.slideCount <= 1) {
        return 0
    }

    return slide < 1 ? galleryState.slideCount : 1
}

function getTargetSize() {
    return Math.max(viewState.viewportH, viewState.viewportW) * (window.devicePixelRatio || 1)
}

function preloadPanes() {
    if (!optionState.preload) {
        return
    }

    for (const pane of dom.panes) {
        if (pane !== dom.panel && pane._slide) {
            preloadPaneMedia({
                anchors: galleryState.anchors,
                getTargetSize,
                optionsGroup: optionState.group,
                pane,
                onError: handleMediaError,
                onLoaded(element) {
                    // A fast swipe can activate a neighbor before its image has loaded.
                    if (dom.media === element) {
                        updateMediaViewport()
                    }
                },
            })
        }
    }
}

function flushPaneBuffer() {
    galleryState.slideAnimation?.cancel()
    galleryState.slideAnimation = null
    const direction = galleryState.panePendingDirection
    if (!direction) {
        return
    }

    positionPanes(dom.panes, 0)
    updateSlider(centerPane)
    galleryState.panePendingDirection = 0

    // Restore the zoomed image only after it has slid out of view.
    const previous = dom.panes[centerPane - direction]
    const media = previous.firstElementChild
    if (media?.style.transform) {
        toggleAnimation(media)
        media.style.setProperty('transform', '')
        previous.style.setProperty('transform', '')
    }
}

function handleMediaError(element) {
    disposeSlideMedia(element)
    if (dom.media === element) {
        dom.media = null
        syncZoomControls()
        dom.spinner.classList.add('error')
        dom.spinner.classList.remove('spin')
    }
}

function initSlide(panel, sliding) {
    Object.assign(dom, {
        media: panel.firstElementChild,
        panel,
    })

    if (dom.media) {
        applyMountedSlideMedia(sliding)

        return
    }

    const spinner = parseOptionValue(optionState.values, 'spinner', true)
    if (spinner) {
        dom.spinner.classList.add('spin')
    }

    dom.media = mountImage(panel, galleryState.gallery, {
        onError: handleMediaError,
        onLoaded(element) {
            if (dom.media === element) {
                dom.spinner.classList.remove('spin')
                applyMountedSlideMedia(sliding)
            }
        },
    })

    syncZoomControls()
    spinner || dom.media.style.setProperty('visibility', 'visible')
}

function applyMountedSlideMedia(sliding) {
    disableAutofit()

    if (optionState.fit) {
        dom.media.classList.add(optionState.fit)
    }

    updateMediaViewport()

    if (!sliding) {
        prepareStyle(dom.media, prepareAnimation)
    }

    dom.media.style.setProperty('opacity', 1)
    dom.media.style.setProperty('transform', '')
    dom.media.style.setProperty('visibility', 'visible')
}

function cleanupCurrentSlideMedia(sliding) {
    const { media, panel } = dom
    if (!media || (optionState.preload && !uiState.toggleAutofit)) {
        return
    }
    if (!sliding || media.onerror) {
        disposeSlideMedia(media)
        return
    }

    toggleAnimation(media, true)
    prepareAnimation()
    updatePanel()
    setTimeout(() => {
        if (media !== dom.media && media.parentNode === panel) {
            disposeSlideMedia(media)
        }
    }, advanceDuration + extraDuration)
}

function renderPage(paneIndex) {
    const { currentSlide, slideCount, gallery } = galleryState
    const { title } = gallery
    const description = parseOptionValue(optionState.values, 'description')
    const content = { title, description }
    const hasContent = !!(title || description)
    const shouldShowNext = !!getAdjacentSlide(currentSlide, 1)
    const shouldShowPrev = !!getAdjacentSlide(currentSlide, -1)
    const shouldSlide = paneIndex !== centerPane
    const direction = paneIndex - centerPane
    const animate = shouldSlide && interactionState.position !== -direction * viewState.viewportW
    if (animate) {
        galleryState.panePendingDirection = direction
        settleSlider(paneIndex)
    }
    dom.spinner.classList.remove('error', 'spin')
    syncPaneBuffer(dom.panes, currentSlide, galleryState.slideCount, getAdjacentSlide, galleryState.panePendingDirection)
    if (!animate) {
        updateSlider(centerPane)
    }
    initSlide(dom.panes[centerPane], shouldSlide)
    resetInteractionState()

    for (const pane of dom.panes) {
        pane.setAttribute('aria-hidden', pane === dom.panel ? 'false' : 'true')
    }

    toggleAnimation(dom.panel)
    updatePanel()

    preloadPanes()

    if (hasContent) {
        dom.title.textContent = title || ''
        dom.description.textContent = description || ''

        toggleDisplay(dom.title, content.title)
        toggleDisplay(dom.description, content.description)

        dom.footer.style.setProperty('transform', optionState.autohide === 'all' ? '' : 'none')
    }

    if (optionState.autohide) {
        autohide()
    } else {
        menu(true)
    }

    toggleVisibility(dom.footer, hasContent)
    toggleVisibility(dom.pagePrev, shouldShowPrev)
    toggleVisibility(dom.pageNext, shouldShowNext)
    dom.page.textContent = slideCount > 1 ? `${currentSlide} / ${slideCount}` : ''
    syncPageAccessibility(currentSlide, shouldShowPrev, shouldShowNext)
    syncDialogAccessibility(content)
    syncMediaAccessibility(content)
}

function syncFullscreenControl() {
    const button = controlsDom.fullscreen
    const active = !!document.fullscreenElement
    if (document.fullscreenElement !== document.documentElement) {
        uiState.ownsFullscreen = false
    }
    if (button) {
        button.classList.toggle('on', active)
        button.setAttribute('aria-label', active ? 'Exit fullscreen' : controls.fullscreen.label)
    }
}

function resizeListener() {
    updateWidgetViewport()

    if (dom.media) {
        updateMediaViewport()
        updatePanel(viewState.x, viewState.y)
    }
}

function updateWidgetViewport() {
    const rect = widget.getBoundingClientRect()

    Object.assign(viewState, {
        centerX: rect.left + rect.width * half,
        centerY: rect.top + rect.height * half,
        viewportH: widget.clientHeight,
        viewportW: widget.clientWidth,
    })
}

function updateScroll(forceScale) {
    dom.media.style.setProperty('transform', `translate(-50%, -50%) scale(${forceScale || viewState.scale})`)
}

function updateSlider(index, offset = 0) {
    dom.slider.style.setProperty('transform', `translateX(${-index * percentFactor + offset}%)`)
}

function toggleListenerState(install) {
    toggleListener(install, window, 'keydown', keyListener)
    toggleListener(install, window, 'keyup', releaseControl)
    toggleListener(install, window, 'blur', releaseControl)
    toggleListener(install, window, 'resize', resizeListener)
    toggleListener(install, window, 'popstate', historyListener)
    toggleListener(install, document, 'fullscreenchange', syncFullscreenControl)
}

function historyListener() {
    if (dom.panel && historyState.modalActive) {
        historyState.popClosing = true
        close(true)
    }
}

function releaseControl(event) {
    if (event.type === 'blur' || event.key === 'Control') {
        uiState.controlDown = false
    }
}

function keyListener(event) {
    if (event.key === 'Control') {
        uiState.controlDown = true
        return
    }

    if (!dom.panel) {
        return
    }

    if (trapFocus(event)) {
        return
    }

    switch (event.key) {
        case 'Backspace':
            event.preventDefault()
            autofit()
            break

        case 'Escape':
            event.preventDefault()
            close()
            break

        case 'ArrowLeft':
            event.preventDefault()
            prev()
            break

        case 'ArrowRight':
            event.preventDefault()
            next()
            break

        case 'ArrowUp':
        case '+':
            event.preventDefault()
            zoomIn()
            break

        case 'ArrowDown':
        case '-':
            event.preventDefault()
            zoomOut()
            break
    }
}

const driftLimit = 8
const sampleGap = 90

function verticalWheel(event, dx, dy, nativeScroll) {
    // Require a continuous stream before moving the photograph.
    const { timeStamp } = event
    const pending = interactionState.verticalSample
    if (!interactionState.mode) {
        if (!pending || dy * pending.dy <= 0) {
            interactionState.verticalSample = { dy, timeStamp }
            return
        }
        if (Math.abs(dy + pending.dy) <= driftLimit) {
            pending.dy += dy
            pending.timeStamp = timeStamp
            return
        }
        interactionState.verticalSample = null
    }
    const travel = dy + (pending?.dy || 0)
    if (isZoomed()) {
        interactionState.mode = 'pan'
        swipe(dx, travel, timeStamp)
    } else {
        updateDismiss(interactionState.offset + travel)
    }
    scheduleWheelEnd(event, nativeScroll, sampleGap)
}

const idleDelay = 42

// Only used after a timeout release in engines without a momentum flag.
function isWheelTail({ deltaX, timeStamp }, vertical, dy) {
    const tail = uiState.wheelTail
    const gap = timeStamp - tail.timeStamp
    if (vertical && gap < idleDelay && Math.abs(dy) <= driftLimit) {
        tail.timeStamp = timeStamp
        return true
    }

    const tailGap = 200
    const noise = 4
    const jitter = 0.2
    const previous = Math.abs(tail.deltaX)
    const repeated = gap >= idleDelay && Math.abs(deltaX) >= tail.initial
    if (repeated || gap >= tailGap || deltaX * tail.deltaX <= 0 || Math.abs(deltaX) > previous + Math.max(noise, previous * jitter)) {
        return false
    }
    tail.timeStamp = timeStamp
    tail.deltaX = deltaX
    return true
}

function wheelListener(event) {
    const { ctrlKey, deltaMode, deltaX = 0, deltaY = 0, timeStamp } = event
    if (!dom.panel || interactionState.first || interactionState.gesture) {
        event.preventDefault()
        return
    }

    // Chromium reports trackpad pinches as Ctrl + pixel wheel events.
    // Their legacy wheelDeltaY can look exactly like a mouse notch.
    if (ctrlKey) {
        event.preventDefault()
        if (deltaMode || uiState.controlDown || !deltaY || event.momentum) {
            return
        }
        if (interactionState.mode !== 'pinch') {
            finishSwipe()
        }
        uiState.wheelTail = null
        const sensitivity = 0.01
        wheelPinch(event, -deltaY * sensitivity)
        return
    }

    if (interactionState.mode === 'pinch') {
        event.preventDefault()
        return
    }

    const vertical = Math.abs(deltaX) < Math.abs(deltaY)
    const sample = interactionState.verticalSample
    if (sample && timeStamp - sample.timeStamp > sampleGap) {
        interactionState.verticalSample = null
    }
    const notch = 120
    // Accelerated mouse wheels can report unequal pixel steps without a legacy notch.
    const largeStep = 32
    const stepped =
        deltaMode ||
        (!deltaX &&
            !interactionState.mode &&
            ((Math.abs(deltaY) >= largeStep && !interactionState.verticalSample) || (event.wheelDeltaY && event.wheelDeltaY % notch === 0)))
    const nativeScroll = dom.track && !stepped && dom.track.contains(event.target)
    if (!nativeScroll || event.momentum) {
        event.preventDefault()
    }

    const lineHeight = 16
    const unit = deltaMode === WheelEvent.DOM_DELTA_LINE ? lineHeight : 1
    const page = deltaMode === WheelEvent.DOM_DELTA_PAGE
    const dx = -deltaX * (page ? viewState.viewportW : unit)
    const dy = -deltaY * (page ? viewState.viewportH : unit)

    // The first inertial sample is finger-up. Only a pan may keep moving
    // under OS momentum. It must never start a second swipe or a zoom.
    if (event.momentum) {
        if (interactionState.mode === 'pan') {
            resetInteractionState({ panMomentum: true })
        }
        if (interactionState.panMomentum) {
            updatePanel(viewState.x + dx, viewState.y + dy)
        } else {
            finishSwipe(true, event)
        }
        return
    }

    interactionState.panMomentum = false
    const nativeMomentum = 'momentum' in event
    const directScroll = nativeScroll && !nativeMomentum

    // A gesture that began during a transition must not resume on the next pane.
    if (interactionState.mode === 'blocked' || (directScroll && galleryState.slideAnimation && !interactionState.mode && !vertical && dx)) {
        interactionState.mode = 'blocked'
        scheduleWheelEnd(event, nativeScroll, idleDelay)
        return
    }

    if (!nativeMomentum && uiState.wheelTail && isWheelTail(event, vertical, dy)) {
        return
    }

    uiState.wheelTail = null
    if (interactionState.mode === 'dismiss' || (vertical && !interactionState.mode)) {
        if (stepped) {
            interactionState.verticalSample = null
            return
        }
        verticalWheel(event, dx, dy, nativeScroll)
        return
    }

    interactionState.verticalSample = null
    if (!dx && interactionState.mode !== 'pan') {
        return
    }

    interactionState.mode ||= 'swipe'
    // Give a horizontal trackpad stroke comparable travel on wide displays.
    // Zoomed content and pointer drags stay in unscaled CSS pixels.
    const referenceWidth = 900
    const maxGain = 1.7
    const gain = isZoomed() || deltaMode ? 1 : Math.max(1, Math.min(maxGain, viewState.viewportW / referenceWidth))
    swipe(dx * gain, dy, timeStamp, directScroll)

    if (!interactionState.preview && !interactionState.offset && interactionState.mode !== 'pan') {
        resetInteractionState()
        return
    }

    const stopDelay = 34
    scheduleWheelEnd(event, nativeScroll, nativeMomentum ? stopDelay : idleDelay)
}

function scheduleWheelEnd(event, nativeScroll, delay) {
    // A real scroll owns the release until scrollend or the first momentum sample.
    if (interactionState.scrolling) {
        return
    }
    // Fall back if the browser never starts scrolling (e.g. subpixel deltas).
    const scrollStartTimeout = 120
    clearTimeout(interactionState.wheelTimer)
    interactionState.wheelTimer = setTimeout(finishSwipe, nativeScroll ? scrollStartTimeout : delay, true, event)
}

function wheelPinch(event, change) {
    const scale = (interactionState.pinchScale ?? viewState.scale) * Math.exp(change)
    const pinchEndDelay = 120
    clearTimeout(interactionState.pinchTimer)
    pinch(scale, event)
    interactionState.pinchTimer = setTimeout(finishPinch, pinchEndDelay)
}

function pinch(scale, point, origin) {
    interactionState.mode = 'pinch'
    const minPreview = 0.5
    interactionState.pinchScale = scale
    dom.slider.style.scale = scale < 1 ? String(Math.max(minPreview, scale)) : ''
    zoom(scale, point, origin, false)
}

function finishPinch() {
    const { pinchScale } = interactionState
    const dismissScale = 0.75
    clearTimeout(interactionState.pinchTimer)
    interactionState.pinchTimer = 0
    interactionState.pinchScale = null
    interactionState.mode = ''
    if (pinchScale === null || pinchScale >= 1) {
        return false
    }
    const from = dom.slider.style.scale
    dom.slider.style.scale = ''
    if (pinchScale <= dismissScale) {
        resetInteractionState()
        close()
        return true
    }
    dom.slider.animate([{ scale: from }, { scale: '1' }], { duration: 150, easing: 'ease-out' })
    return false
}

// Safari reports trackpad pinches as cumulative GestureEvents.
function gestureListener(event) {
    event.preventDefault()

    const point = Number.isFinite(event.clientX) && Number.isFinite(event.clientY) ? event : null

    if (event.type === 'gestureend' && interactionState.gesture) {
        interactionState.gesture = null
        finishPinch()
    } else if (dom.media && !interactionState.first) {
        if (event.type === 'gesturestart') {
            finishSwipe()
            interactionState.gesture = zoomOrigin(point)
        } else if (interactionState.gesture) {
            pinch(interactionState.gesture.scale * event.scale, point, interactionState.gesture)
        }
    }
}

function autohide() {
    if (!optionState.autohide) {
        return
    }

    const delay = 3000
    uiState.hideCooldown = performance.now() + delay
    if (!uiState.hide) {
        widget.classList.add('menu')
        uiState.hide = setTimeout(hideMenu, delay)
    }
}

function hideMenu() {
    const remaining = uiState.hideCooldown - performance.now()
    if (remaining > 0) {
        uiState.hide = setTimeout(hideMenu, remaining)
    } else {
        menu(false)
    }
}

export function menu(visible = !widget.classList.contains('menu')) {
    clearTimeout(uiState.hide)
    uiState.hide = 0
    widget.classList.toggle('menu', visible)
    if (visible) autohide()
}

function swipe(dx, dy, timeStamp, directScroll = false) {
    const width = viewState.viewportW
    const zoomed = isZoomed()
    if (zoomed) {
        // On reversal, undo only the visible stretch before resuming the pan.
        const offset = interactionState.edge ? interactionState.position : interactionState.offset
        if (interactionState.edge && offset * dx < 0 && Math.abs(dx) < Math.abs(offset)) {
            interactionState.position = interactionState.carry = offset + dx
            interactionState.offset = 0
            updateSlider(centerPane, (interactionState.position / width) * percentFactor)
            return
        }
        if (interactionState.preview && offset * (offset + dx) <= 0) {
            dx += offset
            updateSlider(centerPane)
            interactionState.preview = false
            interactionState.edge = false
            interactionState.offset = interactionState.position = interactionState.carry = 0
        }

        if (!interactionState.preview) {
            const { x, y } = viewState
            toggleAnimation(dom.panel)
            dom.media && toggleAnimation(dom.media)
            updatePanel(x + dx, y + dy)

            // Only the horizontal travel beyond the image edge belongs to the swipe.
            const overflow = x + dx - viewState.x
            const axisRatio = 6
            if (!overflow || Math.abs(dx) < Math.abs(dy) * axisRatio) {
                interactionState.mode = 'pan'
                interactionState.velocity = 0
                interactionState.lastMove = timeStamp
                return
            }
            interactionState.mode = 'swipe'
            dx = overflow
        }
    }

    // Native scrollend carries no release velocity. Only a pointer lift or
    // an explicit momentum phase can project a flick.
    if (!directScroll) {
        const { lastMove, origin } = interactionState
        const elapsed = timeStamp - (lastMove ?? origin?.timeStamp ?? timeStamp)
        const sampleWindow = 32
        if (elapsed > 0) {
            if (dx * interactionState.velocity < 0) {
                interactionState.velocity = 0
            }
            const weight = Math.min(1, elapsed / sampleWindow)
            interactionState.velocity += weight * (dx / elapsed - interactionState.velocity)
        }
        interactionState.lastMove = timeStamp
    }

    const reversing = interactionState.edge && interactionState.offset * dx < 0
    // Take up only the visible stretch on reversal, not the unbounded
    // input that accumulated against the first or last image.
    if (reversing) {
        interactionState.carry = interactionState.position
    }
    const distance = reversing ? dx : interactionState.offset + dx
    const adjacent = distance && getAdjacentSlide(galleryState.currentSlide, distance < 0 ? 1 : -1)

    interactionState.edge = !adjacent && !!distance && (zoomed || galleryState.slideCount > 1)
    interactionState.offset = adjacent || interactionState.edge ? Math.max(-width, Math.min(width, distance)) : 0

    if (!interactionState.offset && !interactionState.preview) {
        return
    }

    if (!interactionState.preview) {
        // Grab the active pane where it is on screen, before rotating the buffer.
        const remaining = galleryState.slideAnimation ? dom.panel.getBoundingClientRect().left + width * half - viewState.centerX - viewState.x : 0
        flushPaneBuffer()
        interactionState.preview = true
        interactionState.carry = Math.max(-width, Math.min(width, remaining))
    }

    const edgeLimit = 44
    const friction = 4
    const { carry, edge, offset } = interactionState
    let position = offset
    if (edge) {
        const stretch = edgeLimit - Math.min(edgeLimit, Math.max(0, carry * Math.sign(offset)))
        position = (offset * stretch) / (friction * edgeLimit + Math.abs(offset))
    }

    // Without a momentum phase the trackpad drives the whole transition.
    // Reserving travel here would stall the slide short of its destination.
    const midpoint = width * half
    if (!directScroll && Math.abs(position) > midpoint) {
        const excess = Math.abs(position) - midpoint
        position = Math.sign(position) * (midpoint + excess / (1 + excess / midpoint))
    }
    const nextPosition = Math.max(-width, Math.min(width, carry + position))
    if (directScroll && nextPosition === interactionState.position && !carry) {
        return
    }
    interactionState.position = nextPosition
    updateSlider(centerPane, (interactionState.position / width) * percentFactor)
}

function settleSlider(index) {
    const { velocity, position } = interactionState
    const width = viewState.viewportW
    const travel = (centerPane - index) * width - position
    const distance = Math.abs(travel)
    const returning = index === centerPane && distance < width * half
    const reboundDuration = 80
    const baseDuration = returning ? reboundDuration : advanceDuration
    // After native scrolling, only animate the distance left at release.
    const fraction = Math.sqrt(Math.min(1, distance / width))
    const duration = Math.round(interactionState.scrolling && !returning ? advanceDuration * fraction : baseDuration + extraDuration * fraction)

    // Avoid a slow start when the browser reports no release velocity.
    const start = 0.26
    const minSlope = 0.22
    const maxSlope = 0.5
    const returnSlope = 0.5
    const slope = returning ? returnSlope : Math.min(maxSlope, Math.max(minSlope, (velocity * start * duration) / (travel || 1)))
    // Once a second forward swipe commits, the outgoing pane is the
    // furthest one still mounted. Never start beyond it.
    const from = Math.abs(travel) > width ? `translateX(${-centerPane * percentFactor}%)` : dom.slider.style.transform
    updateSlider(index)
    const animation = dom.slider.animate([{ transform: from }, { transform: dom.slider.style.transform }], {
        duration,
        easing: `cubic-bezier(${start},${slope},.48,1)`,
    })
    galleryState.slideAnimation = animation
    // A suspended animation timeline can leave the gallery between panes.
    // Finish only this transition if the browser misses its last frame.
    const frameBudget = 50
    const deadline = setTimeout(() => {
        if (galleryState.slideAnimation === animation) {
            animation.finish()
        }
    }, duration + frameBudget)
    animation.finished.then(
        () => {
            clearTimeout(deadline)
            if (galleryState.slideAnimation === animation) {
                flushPaneBuffer()
            }
        },
        () => clearTimeout(deadline),
    )
}

function finishSwipe(released = false, event) {
    const { mode, offset, preview, first, second, lastMove } = interactionState

    interactionState.verticalSample = null
    if ((mode === 'pinch' || mode === 'blocked') && !first) {
        resetInteractionState()
        return
    }
    if (mode === 'dismiss' && !first) {
        finishDismiss(released, close)
        return
    }
    interactionState.panMomentum = false
    if (mode === 'pan' && !first) {
        resetInteractionState()
        return
    }
    if (mode !== 'swipe') {
        return
    }

    // Only project a flick on actual lift. A timeout is a stationary release.
    const recent = 65
    if ((!event?.momentum && event?.type !== 'pointerup') || event.timeStamp - lastMove > recent) {
        interactionState.velocity = 0
    }

    const minFraction = 0.65
    const projectionMs = 80
    const swipeFraction = 0.21
    const maxDistance = 110
    const threshold = Math.min(maxDistance, viewState.viewportW * swipeFraction)
    const distance = Math.abs(offset)
    const projected = distance + Math.sign(offset) * interactionState.velocity * projectionMs
    const advance = distance >= threshold * minFraction && (projected >= threshold || distance >= viewState.viewportW * half)

    uiState.wheelTail =
        event?.deltaX && !('momentum' in event) ? { deltaX: event.deltaX, initial: Math.abs(event.deltaX), timeStamp: event.timeStamp } : null

    if (released && !interactionState.edge && advance && (offset < 0 ? next() : prev())) {
        return
    }

    if (preview) {
        if (released) {
            settleSlider(centerPane)
        } else {
            updateSlider(centerPane)
        }
    }

    resetInteractionState(second ? { first, second } : {})
}

export function fullscreen(init) {
    const active = !!document.fullscreenElement
    if (init === active) {
        return
    }
    if (active) {
        document.exitFullscreen().catch(syncFullscreenControl)
    } else if (document.documentElement.requestFullscreen) {
        uiState.ownsFullscreen = true
        document.documentElement.requestFullscreen().catch(syncFullscreenControl)
    }
}

function zoomIn() {
    zoom(viewState.scale / zoomFactor)
}

function zoomOut() {
    zoom(viewState.scale * zoomFactor)
}

export function zoom(factor, point, origin, animate = !point) {
    if (!dom.media || !viewState.mediaW) {
        return
    }

    if (viewState.scale === 1 && factor > 1) {
        // Anchor the new zoom to the active image even during a slide change.
        uiState.wheelTail = null
        flushPaneBuffer()
    }

    const minZoomStep = 0.000001
    const anchor = origin || zoomOrigin(point)

    viewState.scale = factor > 1 + minZoomStep ? Math.min(maxZoom, factor) : 1
    syncZoomControls()
    const transition = animate ? 'transform 240ms cubic-bezier(.22,.75,.32,1)' : 'none'
    dom.media.style.setProperty('transition', transition)
    dom.panel.style.setProperty('transition', transition)
    updatePanel(
        (point ? point.clientX - viewState.centerX : 0) - anchor.x * viewState.scale,
        (point ? point.clientY - viewState.centerY : 0) - anchor.y * viewState.scale,
    )
    updateScroll()
}

function showGallery() {
    if (!historyState.modalActive) {
        history.pushState({ glidara: true }, '')
        historyState.modalActive = true
    }

    toggleAnimation(widget, true)
    widget.classList.add('show')
    widget.setAttribute('aria-hidden', 'false')

    toggleListenerState(true)
    syncFullscreenControl()
    window.requestAnimationFrame(focusDialog)
}

export function download() {
    if (dom.media) {
        const anchor = galleryState.gallery?.anchor
        const original = anchor?.tagName === 'IMG' && anchor.getAttribute('src')?.trim()
        downloadImage(dom.body, original || dom.media.currentSrc || dom.media.src)
    }
}

function clearGallery() {
    galleryState.slideAnimation?.cancel()
    clearTimeout(uiState.hide)
    optionState.className && widget.classList.remove(optionState.className)
    clearAllPanes(dom.panes)
    resetSessionState()
}

export function close(hashchange) {
    if (!hashchange) {
        if (historyState.modalActive && !historyState.popClosing) {
            historyState.popClosing = true
            history.back()
        }
        return
    }

    const { returnFocusTo } = uiState
    widget.classList.remove('show')
    widget.setAttribute('aria-hidden', 'true')
    if (uiState.ownsFullscreen && document.fullscreenElement === document.documentElement) {
        fullscreen(false)
    }
    uiState.ownsFullscreen = false
    toggleListenerState()
    clearGallery()
    historyState.modalActive = false
    historyState.popClosing = false

    closeTimer = setTimeout(() => {
        if (historyState.modalActive) {
            return
        }
        widget.close()
        widget.remove()
        dom.body.classList.remove('gld-open')
        document.dispatchEvent(new Event('glidara:toggle'))
        restoreFocus(returnFocusTo)
        uiState.returnFocusTo = null
    }, closeDuration)
}

export function prev() {
    const slide = getAdjacentSlide(galleryState.currentSlide, -1)
    if (slide) {
        return goto(slide, false)
    }
}

export function next() {
    const slide = getAdjacentSlide(galleryState.currentSlide, 1)
    if (slide) {
        return goto(slide, true)
    }
}

export function goto(slide, directionOverride) {
    if (isValidSlide(slide, galleryState.slideCount) && slide !== galleryState.currentSlide) {
        const direction = typeof directionOverride === 'boolean' ? directionOverride : slide > galleryState.currentSlide

        flushPaneBuffer()
        galleryState.currentSlide = slide
        setupPage(direction)

        return true
    }
}

function setupPage(direction) {
    const neighbor = centerPane + (direction ? 1 : -1)
    const adjacent = dom.panes[neighbor]._slide === galleryState.currentSlide
    cleanupCurrentSlideMedia(adjacent)
    resetViewState({
        centerX: viewState.centerX,
        centerY: viewState.centerY,
        viewportH: viewState.viewportH,
        viewportW: viewState.viewportW,
    })

    applyOptions(galleryState.anchors[galleryState.currentSlide - 1])
    renderPage(adjacent ? neighbor : centerPane)
}

export { autofit }

export default {
    init,
    fullscreen,
    download,
    autofit,
    next,
    prev,
    goto,
    close,
    zoom,
    menu,
    show,
}
