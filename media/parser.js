// Keep the art direction and format already selected by the browser.
function selectedSource(image) {
    const picture = image.closest?.('picture')
    if (!picture || !image.currentSrc) return

    for (const source of picture.querySelectorAll('source[srcset]')) {
        for (const candidate of source.srcset.split(',')) {
            const [url] = candidate.trim().split(/\s+/, 1)
            if (url && URL.canParse(url, image.baseURI) && new URL(url, image.baseURI).href === image.currentSrc) {
                return source
            }
        }
    }
}

export default function parseSrc(anchor, size, options) {
    let bestSize = 0
    let distance = Infinity
    for (const key of Object.keys(options)) {
        if (!/^src[1-9]\d*$/.test(key) || !options[key]) continue
        const resolution = Number(key.slice('src'.length))
        const diff = Math.abs(size - resolution)
        if (diff < distance || (diff === distance && resolution > bestSize)) {
            bestSize = resolution
            distance = diff
        }
    }
    if (bestSize) return { src: options[`src${bestSize}`] }

    const source = options.srcset ? null : selectedSource(anchor)
    return {
        src: options.src || anchor.currentSrc || options.href || anchor.src || anchor.href,
        srcset: options.srcset || source?.srcset || anchor.srcset,
        sizes: options.sizes || source?.sizes || anchor.sizes,
    }
}
