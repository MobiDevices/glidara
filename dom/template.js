import { paneCount } from '../panes/buffer.js'

const template = document.createElement('dialog')
template.id = 'glidara'
template.setAttribute('role', 'dialog')
template.setAttribute('aria-hidden', 'true')
template.setAttribute('aria-modal', 'true')
template.setAttribute('aria-label', 'Media viewer')
template.tabIndex = -1
template.innerHTML = `
    <div class="gld-spinner"></div>
    <div class="gld-track">
        <div class="gld-viewport">
            <div class="gld-scene">${'<div class="gld-pane" hidden></div>'.repeat(paneCount)}</div>
        </div>
    </div>
    <div class="gld-header"><div class="gld-page"></div></div>
    <div class="gld-footer">
        <div class="gld-title" id="gld-title"></div>
        <div class="gld-description" id="gld-description"></div>
    </div>
    <button type="button" class="gld-prev"></button>
    <button type="button" class="gld-next"></button>
`

export default template
