import { cancelEvent } from '../dom/helper.js'
import { dom, galleryState, interactionState as state, resetInteractionState, viewState } from '../core/state.js'

import { isZoomed, updatePanel, zoomOrigin } from './viewport.js'

export const closeDuration = 200
const dragThreshold = 6
const tapInterval = 300
const tapRadius = 30
const dismissFraction = 0.15
const dismissLimit = 120
const half = 0.5

function distance(a, b) {
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

function pinchCenter() {
    const { first, second } = state

    return {
        clientX: (first.clientX + second.clientX) * half,
        clientY: (first.clientY + second.clientY) * half,
    }
}

export function updateDismiss(distance) {
    state.mode = 'dismiss'
    state.offset = Math.max(0, distance)
    dom.slider.style.translate = `0 ${state.offset}px`
}

export function finishDismiss(released, close) {
    const distance = state.offset
    const from = dom.slider.style.translate
    resetInteractionState()
    if (released && distance >= Math.min(dismissLimit, viewState.viewportH * dismissFraction)) {
        dom.slider
            .animate([{ translate: from }, { translate: '0 100%' }], { duration: closeDuration, fill: 'forwards' })
            .finished.then((animation) => animation.cancel())
        close()
    } else if (from) {
        dom.slider.animate([{ translate: from }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' })
    }
}

export function bindInteractions(track, { autohide, close, menu, swipe, finishSwipe, pinch, finishPinch, zoom }) {
    function start(event) {
        if (
            !dom.panel ||
            event.button !== 0 ||
            state.second ||
            (state.first && (event.pointerType !== 'touch' || state.first.pointerType !== 'touch'))
        ) {
            return
        }

        cancelEvent(event, true)
        track.setPointerCapture(event.pointerId)

        if (!state.first) {
            clearTimeout(state.tapTimer)
            finishSwipe()
            state.first = event
            state.origin = event
            return
        }

        state.second = event
        dom.slider.style.translate = ''
        finishSwipe()
        state.mode = 'pinch'
        state.origin = zoomOrigin(pinchCenter())
        state.origin.distance = Math.max(1, distance(state.first, state.second))
    }

    function move(event) {
        const { first, second, origin } = state

        if (!first) {
            event.pointerType === 'mouse' && autohide()
            return
        }

        if (first.pointerId === event.pointerId) {
            state.first = event
        } else if (second && second.pointerId === event.pointerId) {
            state.second = event
        } else {
            return
        }

        cancelEvent(event)

        if (second) {
            pinch((origin.scale * distance(state.first, state.second)) / origin.distance, pinchCenter(), origin)
            return
        }

        const previous = state.mode ? first : origin
        const dx = event.clientX - previous.clientX
        const dy = event.clientY - previous.clientY

        if (!state.mode) {
            if (Math.hypot(dx, dy) < dragThreshold) {
                return
            }

            if (Math.abs(dx) > Math.abs(dy) && galleryState.slideCount > 1) {
                state.mode = 'swipe'
            } else if (isZoomed()) {
                state.mode = 'pan'
            } else if (dy > Math.abs(dx)) {
                state.mode = 'dismiss'
            } else if (galleryState.slideCount <= 1) {
                state.mode = 'ignore'
            } else {
                // Let an upward start turn into a horizontal drag.
                return
            }
        }

        if (state.mode === 'dismiss') {
            updateDismiss(event.clientY - origin.clientY)
        } else if (state.mode === 'pan' && !isZoomed()) {
            updatePanel(viewState.x + dx, viewState.y + dy)
        } else if (state.mode === 'swipe' || state.mode === 'pan') {
            swipe(dx, dy, event.timeStamp)
        }
    }

    function end(event) {
        const { first, second, lastTap } = state

        if (!first || (event.pointerId !== first.pointerId && (!second || event.pointerId !== second.pointerId))) {
            return
        }

        cancelEvent(event)

        const released = event.type === 'pointerup'

        if (second && released) {
            if (finishPinch()) {
                return
            }
            // Continue panning with the remaining finger, even at minimum zoom.
            state.first = event.pointerId === first.pointerId ? second : first
            state.second = null
            state.mode = 'pan'
            return
        }

        if (released && (first.clientX !== event.clientX || first.clientY !== event.clientY)) {
            move(event)
        }

        const { mode } = state
        if (mode === 'dismiss') {
            finishDismiss(released, close)
            return
        }

        if (mode === 'swipe') {
            finishSwipe(released, event)
            return
        }

        resetInteractionState()

        if (released && !mode) {
            if (
                lastTap &&
                lastTap.pointerType === event.pointerType &&
                event.timeStamp - lastTap.timeStamp <= tapInterval &&
                distance(event, lastTap) <= tapRadius &&
                dom.media?.naturalWidth &&
                viewState.mediaW
            ) {
                const actual = dom.media.naturalWidth / viewState.mediaW
                const fallbackZoom = 2
                zoom(isZoomed() ? 1 : actual > 1 ? actual : fallbackZoom, event, zoomOrigin(event), true)
                return
            }
            state.lastTap = event
            state.tapTimer = setTimeout(() => {
                state.lastTap = null
                state.tapTimer = 0
                menu()
            }, tapInterval)
        }
    }

    track.addEventListener('pointerdown', start, { passive: false })
    track.addEventListener('pointermove', move, true)
    track.addEventListener('pointerup', end, true)
    track.addEventListener('pointercancel', end, true)
    track.addEventListener('lostpointercapture', end, true)
}
