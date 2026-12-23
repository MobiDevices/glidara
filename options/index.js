export function setupSelectors(selectors, config) {
    if (typeof config === 'string') {
        selectors.trigger = config
        selectors.gallery = config

        return
    }

    const { gallerySelector, rootSelector, triggerSelector } = config

    if (typeof triggerSelector === 'string' && triggerSelector.trim()) {
        selectors.trigger = triggerSelector
    }

    if (typeof gallerySelector === 'string' && gallerySelector.trim()) {
        selectors.gallery = gallerySelector
    }

    if (typeof rootSelector === 'string' && rootSelector.trim()) {
        selectors.root = rootSelector
    }
}

export function parseOptionValue(source, key, isDefault) {
    let val = source[key]

    if (typeof val !== 'undefined') {
        val = `${val}`

        return val !== 'false' && (val || isDefault)
    }

    return isDefault
}

export function shouldPreload(options) {
    return parseOptionValue(options, 'preload', true)
}

export function buildOptions(anchor, optionsGroup) {
    return { ...optionsGroup, ...(anchor.dataset || anchor) }
}

function applyControlWhitelist(options, controls) {
    const { control } = options

    if (!control) {
        return
    }

    const whitelist = typeof control === 'string' ? control.split(',') : control

    for (let i = 0; i < controls.length; i++) {
        options[controls[i]] = false
    }

    for (let i = 0; i < whitelist.length; i++) {
        const option = whitelist[i].trim()

        if (option === 'zoom') {
            options['zoom-in'] = true
            options['zoom-out'] = true
        } else {
            options[option] = true
        }
    }
}

export function resolveOptionState(anchor, optionsGroup, controls) {
    const values = buildOptions(anchor, optionsGroup)

    applyControlWhitelist(values, controls)

    return {
        autohide: parseOptionValue(values, 'autohide', true),
        className: values.class,
        fit: values.fit,
        infinite: parseOptionValue(values, 'infinite'),
        preload: shouldPreload(values),
        values,
    }
}
