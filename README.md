# Our Journey 2027

A scroll story made for phones. As you scroll, two 3D figures walk through eight chapters, ending in a wall of framed photos.

**Live page:** https://santosh0220.github.io/our-journey-2027/

## Features

- 3D scenes drawn in the browser with [Three.js](https://threejs.org/)
- Eight story chapters that move with the scroll
- New Year 2027 countdown
- Buttons for fireworks and a flower shower
- Photo wall at the end
- Smooth scrolling is turned off for people who prefer reduced motion

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and styles |
| `story.js` | All the words, chapters and photo captions |
| `world.js` | The 3D world: road, places and people |
| `journey.js` | Builds the cards, countdown and scrolling |
| `photos/web/` | Photos shown on the page |

## Change the story

Edit `story.js`. To show a photo in a chapter, put it in `photos/web/` and set its path:

```js
photo: "photos/web/my-photo.jpg"
```

Photos placed directly in `photos/` are ignored by Git, so they will not appear on the live page.

## Run it on your computer

Open `index.html` in a browser. You need an internet connection, because Three.js and the fonts load from the web.
