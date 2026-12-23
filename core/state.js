export const controlsDom = {}

const defaults = {
    dom: {
        body: null,
        description: null,
        footer: null,
        header: null,
        media: null,
        page: null,
        pageNext: null,
        pagePrev: null,
        panes: [],
        panel: null,
        slider: null,
        spinner: null,
        track: null,
        title: null,
    },
    galleryState: {
        anchors: null,
        currentSlide: 0,
        gallery: null,
        panePendingDirection: 0,
        slideAnimation: null,
        slideCount: 0,
    },
    historyState: {
        modalActive: false,
        popClosing: false,
    },
    interactionState: {
        first: null,
        second: null,
        mode: '',
        preview: false,
        panMomentum: false,
        verticalSample: null,
        pinchScale: null,
        pinchTimer: 0,
        lastMove: null,
        velocity: 0,
        origin: null,
        offset: 0,
        carry: 0,
        position: 0,
        edge: false,
        lastTap: null,
        tapTimer: 0,
        gesture: null,
        wheelTimer: 0,
        scrolling: false,
    },
    optionState: {
        autohide: true,
        className: null,
        fit: null,
        group: null,
        infinite: false,
        preload: true,
        values: null,
    },
    uiState: {
        controlDown: false,
        ownsFullscreen: false,
        hide: 0,
        hideCooldown: 0,
        returnFocusTo: null,
        toggleAutofit: false,
        wheelTail: null,
    },
    viewState: {
        mediaH: 0,
        mediaW: 0,
        scale: 1,
        centerX: 0,
        centerY: 0,
        viewportH: 0,
        viewportW: 0,
        x: 0,
        y: 0,
    },
}

export const dom = { ...defaults.dom }

export const viewState = { ...defaults.viewState }

export const interactionState = { ...defaults.interactionState }

export const galleryState = { ...defaults.galleryState }

export const optionState = { ...defaults.optionState }

export const uiState = { ...defaults.uiState }

export const historyState = { ...defaults.historyState }

export function resetViewState(nextState = {}) {
    Object.assign(viewState, defaults.viewState, nextState)
}

export function resetInteractionState(nextState = {}) {
    clearTimeout(interactionState.tapTimer)
    clearTimeout(interactionState.pinchTimer)
    if (interactionState.pinchScale !== null) {
        dom.slider.style.scale = ''
    }
    if (dom.slider?.style.translate) {
        dom.slider.style.translate = ''
    }
    if (interactionState.wheelTimer) {
        clearTimeout(interactionState.wheelTimer)
    }
    Object.assign(interactionState, defaults.interactionState, nextState)
}

export function resetSessionState() {
    resetInteractionState()
    dom.media = null
    dom.panel = null
    Object.assign(galleryState, defaults.galleryState)
    Object.assign(optionState, defaults.optionState)
    Object.assign(uiState, defaults.uiState, { returnFocusTo: uiState.returnFocusTo, ownsFullscreen: uiState.ownsFullscreen })
}
