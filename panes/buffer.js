import { clearPane } from '../media/gallery.js'

const visiblePanes = 3
const edgePanes = 2
export const centerPane = visiblePanes >> 1
export const paneCount = visiblePanes + edgePanes
export const percentFactor = 100

export function syncPaneBuffer(panes, current, count, getAdjacentSlide, direction) {
    const slides = [getAdjacentSlide(current, -1), current, getAdjacentSlide(current, 1)]
    for (const edge of [1, count]) {
        if (!slides.includes(edge)) {
            slides.push(edge)
        }
    }

    // Keep mounted images, including the exact pane used for a two-slide wrap.
    const ordered = slides.map((slide, index) => {
        const pane = panes[index + direction]
        return pane?._slide === slide ? pane : null
    })
    const available = panes.filter((pane) => !ordered.includes(pane))
    for (const [index, slide] of slides.entries()) {
        if (!ordered[index]) {
            const match = available.findIndex((pane) => pane._slide === slide)
            if (match >= 0) {
                ordered[index] = available.splice(match, 1)[0]
            }
        }
    }

    for (let i = 0; i < panes.length; i++) {
        const pane = ordered[i] || available.shift()
        const slide = slides[i] || 0
        if (pane._slide !== slide) {
            clearPane(pane)
            pane._slide = slide
        }
        pane.hidden = i >= visiblePanes
        panes[i] = pane
    }
    positionPanes(panes, direction)
}

export function positionPanes(panes, direction) {
    for (let i = 0; i < visiblePanes; i++) {
        panes[i].style.setProperty('left', `${(i + direction) * percentFactor}%`)
    }
}
