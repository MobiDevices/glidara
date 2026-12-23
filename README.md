# Glidara.js

A lightweight photo viewer from [MobiDevices.com](https://mobidevices.com/) with touch gestures that feel like Photos on iOS. Swipe to browse, pinch or double-tap to zoom, and swipe down to close. Add `data-glidara` to your images or thumbnail links to open them in a full-window gallery.

## Features

- **Direct gesture control.** Drag with a finger, mouse, or trackpad to reveal the next or previous photo. Reverse direction before releasing to pull the current photo back. The gallery springs back at either end, or wraps around when looping is enabled.
- **Zoom and pan.** Pinch or double-tap to zoom around the gesture, then drag to explore. Keep dragging past the edge of a zoomed photo to reveal its neighbor. Swipe down at fit size or pinch inward past fit size to close.
- **Limited image loading.** The viewer reuses five slide slots regardless of gallery size. By default it preloads neighboring photos and the first and last photos. It supports `srcset` and `sizes`, the source selected in a `<picture>`, and resolution-specific URLs chosen for the viewport and pixel density.
- **Built-in controls.** Navigate with on-screen arrows or the keyboard. The arrows have dark backgrounds for contrast on bright photos, and zoom buttons disable at their limits. The viewer also includes a photo counter, captions, loading and error indicators, an actual-size toggle, image download, and fullscreen where supported. Controls can hide automatically or be configured per gallery or image.
- **Modal behavior.** The viewer locks background scrolling, keeps keyboard focus inside the dialog, announces slide changes, and restores focus on close. Escape and the browser Back button also dismiss it.
- **No runtime dependencies.** Use the ES module and stylesheet directly in the browser or import them from the local package with a bundler.

## HTML

Serve the library directory over HTTP. Give related images or links the same `data-glidara` value. Links can point to full-size files while displaying thumbnails.

```html
<link rel="stylesheet" href="./glidara/glidara.css">
<a data-glidara="travel" href="lake.jpg"><img src="lake-small.jpg" alt="Lake"></a>
<img data-glidara="travel" src="forest.jpg" alt="Forest">
<img data-glidara="portraits" src="portrait.jpg" alt="Portrait">
<script type="module">
    import Glidara from './glidara/glidara.js'
    Glidara.init()
</script>
```

## JavaScript

Pass an array of image objects or a collection of DOM elements. The starting index is one-based.

```js
import Glidara from './glidara/glidara.js'

Glidara.show([
    { src: 'lake.jpg', alt: 'Lake' },
    { src: 'forest.jpg', alt: 'Forest' },
], { index: 2, autohide: false })
```

Use `Glidara.prev()`, `Glidara.next()`, `Glidara.goto(2)`, `Glidara.zoom(2)` and `Glidara.close()` to control the viewer. The API also exposes `menu()`, `autofit()`, `fullscreen()` and `download()`. For existing markup, pass `rootSelector`, `triggerSelector` and `gallerySelector` to `init()`.

## npm

After the first release, install the package with `npm install @vadizar/glidara`. With a bundler, import it in your browser entry point.

```js
import Glidara from '@vadizar/glidara'
import '@vadizar/glidara/glidara.css'

Glidara.init()
```

## Options

Pass options to `show()` or use `data-*` attributes on the gallery root and individual items. Item options override gallery defaults.

| Option | Effect |
| --- | --- |
| `infinite` | Loop from the last photo to the first and back. |
| `preload: false` | Load photos as they are opened. |
| `autohide: false` | Disable automatic hiding of controls. |
| `control: 'close,prev,next,zoom'` | Show only the listed controls. |
| `fit: 'contain'` or `fit: 'cover'` | Fit the whole photo in the viewport or fill the viewport. |
| `title`, `description` | Add a caption. |
| `src1920`, `src2560` | Supply image URLs for different resolutions. |

## Integration

The dialog uses `#glidara` and `.gld-` classes. Glidara.js dispatches `glidara:toggle` on `document` when it adds or removes `gld-open` on the body. The closing animation finishes before scrolling is restored.

## Credits

See [NOTICE](NOTICE) for attribution and [LICENSE](LICENSE) for the Apache 2.0 terms.
