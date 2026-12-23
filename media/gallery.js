import { buildOptions, parseOptionValue, shouldPreload } from '../options/index.js'

import { disposeSlideMedia, mountImage } from './runtime.js'

import parseSrc from './parser.js'

export function buildGallery(anchor, slideOptions, size) {
    const image = anchor.firstElementChild

    return {
        anchor,
        alt: anchor.alt || image?.alt || '',
        ...parseSrc(anchor, size, slideOptions),
        title: parseOptionValue(slideOptions, 'title', anchor.alt || anchor.title || image?.alt || image?.title),
    }
}

export function clearPane(pane) {
    disposeSlideMedia(pane.firstElementChild)
    pane.style.setProperty('transform', '')
}

export function preloadPaneMedia(params) {
    const { anchors, getTargetSize, onLoaded, onError, optionsGroup, pane } = params

    if (pane.firstElementChild) {
        return
    }

    const anchor = anchors[pane._slide - 1]

    if (!anchor) {
        return
    }

    const slideOptions = buildOptions(anchor, optionsGroup)
    if (!shouldPreload(slideOptions)) {
        return
    }

    const paneGallery = buildGallery(anchor, slideOptions, getTargetSize())
    const image = mountImage(pane, paneGallery, { onLoaded, onError })
    image.style.setProperty('visibility', 'visible')
}

export function clearAllPanes(panes) {
    for (const pane of panes) {
        clearPane(pane)
        pane._slide = 0
    }
}
