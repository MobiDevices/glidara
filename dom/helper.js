export function prepareStyle(node, fn) {
    node.style.setProperty('transition', 'none')
    fn()

    // Force reflow so the transition reset is applied before restoring it.
    void node.offsetWidth

    node.style.setProperty('transition', '')
}

export function toggleListener(install, node, event, listener) {
    node[install ? 'addEventListener' : 'removeEventListener'](event, listener, true)
}

export function cancelEvent(event, prevent) {
    event.stopPropagation()
    prevent && event.preventDefault()
}

export function downloadImage(body, src) {
    const link = /** @type {HTMLAnchorElement} */ (document.createElement('a'))
    link.href = src
    link.download = link.pathname.split('/').pop()
    body.appendChild(link)
    link.click()
    body.removeChild(link)
}

export function toggleDisplay(node, state) {
    node.style.setProperty('display', state ? '' : 'none')
}

export function toggleVisibility(node, state) {
    node.style.setProperty('visibility', state ? '' : 'hidden')
}

export function toggleAnimation(node, state) {
    node.style.setProperty('transition', state ? '' : 'none')
}
