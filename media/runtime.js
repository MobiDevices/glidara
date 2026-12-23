export function disposeSlideMedia(media) {
    if (media) {
        media.onload = null
        media.onerror = null
        media.remove()
        media.removeAttribute('srcset')
        media.removeAttribute('src')
    }
}

export function mountImage(panel, gallery, { onLoaded, onError }) {
    const media = /** @type {Image} */ (document.createElement('img'))
    const { anchor } = gallery

    media.alt = gallery.alt || ''

    if (gallery.sizes) {
        media.sizes = gallery.sizes
    }

    if (gallery.srcset) {
        media.srcset = gallery.srcset
    }

    if (anchor && anchor.decoding) {
        media.decoding = anchor.decoding
    }

    if (anchor && anchor.referrerPolicy) {
        media.referrerPolicy = anchor.referrerPolicy
    }

    media.onload = () => {
        media.onload = null
        media.onerror = null
        onLoaded(media)
    }
    media.onerror = () => onError(media)
    if (gallery.src) media.src = gallery.src
    panel.appendChild(media)

    return media
}
