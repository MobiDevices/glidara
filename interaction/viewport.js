import { controlsDom, dom, uiState, viewState } from '../core/state.js'
import { toggleAnimation } from '../dom/helper.js'

export const maxZoom = 50

export function isZoomed() {
    return viewState.scale > 1 || uiState.toggleAutofit
}

export function syncZoomControls() {
    const canZoom = !!dom.media && viewState.mediaW > 0
    controlsDom['zoom-in'].toggleAttribute('disabled', !canZoom || viewState.scale >= maxZoom)
    controlsDom['zoom-out'].toggleAttribute('disabled', !canZoom || !isZoomed())
}

function panLimit(size, viewport) {
    const half = 0.5
    return Math.max(0, (size * viewState.scale - viewport) * half)
}

export function horizontalLimit() {
    return panLimit(viewState.mediaW, viewState.viewportW)
}

export function updateMediaViewport() {
    Object.assign(viewState, {
        mediaH: dom.media.clientHeight,
        mediaW: dom.media.clientWidth,
    })
    syncZoomControls()
}

export function updatePanel(x = 0, y = 0) {
    const limitX = horizontalLimit()
    const limitY = panLimit(viewState.mediaH, viewState.viewportH)

    viewState.x = Math.max(-limitX, Math.min(limitX, x))
    viewState.y = Math.max(-limitY, Math.min(limitY, y))
    dom.panel.style.setProperty('transform', viewState.x || viewState.y ? `translate(${viewState.x}px, ${viewState.y}px)` : '')
}

export function autofit(init) {
    if (!dom.media) {
        return
    }
    uiState.toggleAutofit = viewState.scale === 1 && (typeof init === 'boolean' ? init : !uiState.toggleAutofit)
    viewState.scale = 1

    dom.media.classList.toggle('autofit', uiState.toggleAutofit)
    dom.media.style.setProperty('transform', '')

    updateMediaViewport()
    toggleAnimation(dom.panel)
    updatePanel()
}

export function disableAutofit() {
    if (uiState.toggleAutofit) {
        autofit()
    }
}

export function zoomOrigin(point) {
    // Keep the same image pixel under the cursor or midpoint of the fingers.
    disableAutofit()
    return {
        scale: viewState.scale,
        x: ((point ? point.clientX - viewState.centerX : 0) - viewState.x) / viewState.scale,
        y: ((point ? point.clientY - viewState.centerY : 0) - viewState.y) / viewState.scale,
    }
}
