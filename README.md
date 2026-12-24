<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/visi.gif" width="360" alt="A visi avatar faces the viewer while its feeling changes">
</p>

# visi

A face for your agent. Give it a feeling and tell it what your agent is doing. It can nod while listening or look at the button it just suggested.

<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/banner.webp" width="880" alt="Seven visi characters side by side, each showing a different feeling">
</p>

## Usage

[`visi-react`](https://www.npmjs.com/package/visi-react) needs React 18 or 19 and a browser with WebGL.

```sh
npm install visi-react
```

```tsx
'use client'

import { useState } from 'react'
import { Visi, createVisi } from 'visi-react'

export function Face() {
  const [visi] = useState(() => createVisi({ figure: 'visitor' }))

  function acknowledge() {
    visi.listen()
    visi.feel('warm', { hold: 2 })
    visi.accent('soft-nod')
  }

  return (
    <>
      <div style={{ width: 320, height: 320 }}>
        <Visi visi={visi} />
      </div>
      <button type="button" onClick={acknowledge}>Say hello</button>
    </>
  )
}
```

Create the store once with `createVisi`. Call its methods from the events your app already receives.

`<Visi>` renders the avatar on a canvas that fills its parent element. The canvas background is transparent.

On the server, `<Visi>` renders an empty canvas. Drawing starts in the browser once the component mounts. In the Next.js App Router, create the visi in a client component.

[Feelings](#feelings) · [Activities](#activities) · [Expressiveness](#expressiveness) · [Gaze](#gaze) · [Framing](#framing) · [Characters](#characters) · [Custom characters](#custom-characters) · [Listening](#listening) · [Speech](#speech) · [Agent tool](#using-visi-with-an-agent) · [API reference](#api-reference)

## Feelings

visi has eleven feelings. The picture shows each one on the `visitor` figure.

<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/feelings.webp" width="880" alt="The visitor figure showing each of the eleven feelings, with the name of the feeling under each one">
</p>

Their names are `calm`, `warm`, `curious`, `unsure`, `delighted`, `startled`, `angry`, `deflated`, `docile`, `disdainful` and `neutral`.

```ts
visi.feel('curious')                 // stays until the next feel call
visi.feel('delighted', { hold: 2 })  // returns to the resting mood after 2 seconds
visi.feel('startled', { over: 0.3 }) // the transition takes 0.3 seconds
visi.feel(null)                      // ends the feeling and returns to the resting mood

visi.setRestingMood('warm')
```

The resting mood is the feeling the avatar returns to when another feeling ends. The default is `neutral`. You can set it with the `restingMood` option or change it later with `setRestingMood`.

You can also give a point between feelings. Each coordinate runs from −1 to 1.

```ts
visi.feel('delighted', { over: 0.4, hold: 5, settleMotion: true })
visi.feel({ pleasure: 0.7, arousal: 0.6, dominance: 0.3 }, { settleMotion: true })
```

| Option | Effect | Default |
|---|---|---|
| `over` | Seconds to ease into the feeling, from 0.2 to 2. Changing activity leaves this timing alone. | 0.7 |
| `hold` | Seconds from the call until the return to the resting mood begins. The transition counts towards this time. | Stay until changed |
| `settleMotion` | After the transition, let repeated bouncing, trembling and eye darts quieten. The expression, colours and spikes stay. | `false` |

These options apply to one call. Both a name and a point accept the same options.

## Activities

```ts
visi.idle()
visi.listen()
visi.think()
visi.speak()
visi.work()
```

An activity is what your agent is doing right now. Activities are set separately from feelings. A visi can be thinking and curious at the same time.

Each method sets one activity. In `visi.state` and in presets, the five activities are named `idle`, `listening`, `thinking`, `speaking` and `working`.

While the activity is `working`, the avatar gathers into a ball. This happens once the work has lasted 0.6 seconds. Work that ends sooner never shows the ball. Pass `ballWhileWorking: false` to keep the avatar in its usual form. You can also switch forms yourself with `visi.form('ball')` and `visi.form('figure')`.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/ball.webp" width="140" alt="The ball"><br><code>ball</code></td>
  </tr>
</table>

## Expressiveness

```ts
createVisi({ figure: 'visitor', expressiveness: 0.6 })
```

`expressiveness` sets how strongly feelings and activities move the face, head and shoulders. It runs from 0 to 1 and the default is 1. At 0 every feeling keeps the face of `neutral`. The avatar still blinks and follows its target.

Colours, spikes, accents and the speaking rhythm stay the same at every value. What `startled`, `angry` and `deflated` grow out of the head shrinks with `expressiveness`.

To change it later, call `visi.setExpressiveness(0.3)`. A preset can set it too.

## Gaze

Pass a React ref to `target` when your agent refers to something on screen. The eyes move first. The head and shoulders follow. The app chooses the element and decides when to release it.

```tsx
'use client'

import { useRef, useState } from 'react'
import { Visi, type VisiStore } from 'visi-react'

export function Departure({ visi }: { visi: VisiStore }) {
  const train = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState(false)

  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Visi visi={visi} target={selected ? train : null} style={{ width: 160, height: 160 }} />
      <button ref={train} type="button" aria-pressed={selected} onClick={() => select(!selected)}>
        09:40 to Brighton
      </button>
    </div>
  )
}
```

The avatar follows the element as the page moves. Clear the target or unmount the element to resume pointer following. With `followPointer: false` the avatar faces forward until you give it a target.

For an exact turn, pass coordinates. Both axes run from −1 to 1. Positive `x` faces the viewer's right and positive `y` looks up.

```tsx
<Visi visi={visi} target={{ x: -0.5, y: 0 }} />
```

Upgrading from 0.1.x? Rename the `pose` prop to `target`. Your coordinates stay the same.

The picture shows nine values of `x` from -1 to 1. `y` is 0 in each.

<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/turns.webp" width="880" alt="The visitor figure with its head turned in nine steps from the viewer's left to the viewer's right, each labelled with its x value">
</p>

## Framing

Use `framing="face"` for an avatar beside a message. The default is `"bust"` at every size. Each view of a store can have its own framing and target.

```tsx
<Visi visi={visi} framing="face" style={{ width: 32, height: 32 }} />
```

<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/framing.webp" width="768" alt="Lantern, Visitor and Sentinel. Each pair shows the default bust on the left and face framing on the right.">
</p>

## Characters

A character is a head on a body. visi comes with seven named characters, called figures.

Each picture below is labelled with the figure's name, then its head and its body. Every picture in this section shows the `calm` feeling.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/keeper.webp" width="150" alt="The keeper figure"><br><code>keeper</code><br><code>small</code> on <code>mountain</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/visitor.webp" width="150" alt="The visitor figure"><br><code>visitor</code><br><code>capsule</code> on <code>slight</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/sprout.webp" width="150" alt="The sprout figure"><br><code>sprout</code><br><code>big</code> on <code>slight</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/sentinel.webp" width="150" alt="The sentinel figure"><br><code>sentinel</code><br><code>block</code> on <code>square</code></td>
  </tr>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/lantern.webp" width="150" alt="The lantern figure"><br><code>lantern</code><br><code>pebble</code> on <code>column</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/flame.webp" width="150" alt="The flame figure"><br><code>flame</code><br><code>drop</code> on <code>taper</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/figures/warden.webp" width="150" alt="The warden figure"><br><code>warden</code><br><code>dome</code> on <code>square</code></td>
  </tr>
</table>

```ts
createVisi({ figure: 'flame' })
createVisi({ figure: 'flame', body: 'column' }) // the flame figure's head on the column body
createVisi({ head: 'loaf', body: 'taper' })

visi.character({ figure: 'sentinel' })
visi.character({ head: 'dome' })
```

`createVisi` needs a `figure`, or a `head` and a `body`. If you pass a `figure` with a `head` or a `body`, that part replaces the figure's own. `visi.character` changes the character later and keeps any part you leave out.

There are eight heads. The pictures show each one on the `slight` body.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/small.webp" width="150" alt="The small head"><br><code>small</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/capsule.webp" width="150" alt="The capsule head"><br><code>capsule</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/big.webp" width="150" alt="The big head"><br><code>big</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/block.webp" width="150" alt="The block head"><br><code>block</code></td>
  </tr>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/pebble.webp" width="150" alt="The pebble head"><br><code>pebble</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/drop.webp" width="150" alt="The drop head"><br><code>drop</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/dome.webp" width="150" alt="The dome head"><br><code>dome</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/heads/loaf.webp" width="150" alt="The loaf head"><br><code>loaf</code></td>
  </tr>
</table>

There are seven bodies. The pictures show each one with the `capsule` head.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/mountain.webp" width="150" alt="The mountain body"><br><code>mountain</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/column.webp" width="150" alt="The column body"><br><code>column</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/square.webp" width="150" alt="The square body"><br><code>square</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/longneck.webp" width="150" alt="The longneck body"><br><code>longneck</code></td>
  </tr>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/slight.webp" width="150" alt="The slight body"><br><code>slight</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/shrug.webp" width="150" alt="The shrug body"><br><code>shrug</code></td>
    <td align="center"><img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/bodies/taper.webp" width="150" alt="The taper body"><br><code>taper</code></td>
  </tr>
</table>

Any head can be combined with any body. That makes 56 characters. The grid shows all of them. The heads run across the top and the bodies down the side.

<p align="center">
  <img src="https://raw.githubusercontent.com/joshkim456/visi/main/.github/readme/cast.webp" width="880" alt="A grid of all 56 characters, with the eight heads across the top and the seven bodies down the side">
</p>

### Custom characters

`head` also takes an object. It starts from one of the eight heads and changes its shape.

```ts
createVisi({
  head: { from: 'capsule', width: 1.2, height: 0.9, roundness: 0.7 },
  body: 'slight',
  eyes: { size: 1.1, spacing: 0.9, colour: '#2b1a26' },
})

visi.character({ head: { from: 'loaf', width: 0.8 } })
visi.character({ eyes: {} }) // the head's own eyes again
```

| Part of `head` | Description | Range | Default |
|---|---|---|---|
| `from` | The name of the head it starts from | A name in `HEAD_NAMES` | Required |
| `width` | Multiplies the head's width | 0.7 to 1.4 | 1 |
| `height` | Multiplies the head's height. `capsule` stops at 1.26. A head stays at least 0.4 times as tall as it is wide. | 0.7 to 1.4 | 1 |
| `roundness` | 0 is squared off, 0.5 is the head's own curve and 1 is an oval | 0 to 1 | 0.5 |

`eyes` changes the eyes of any head, custom or not.

| Part of `eyes` | Description | Range | Default |
|---|---|---|---|
| `size` | Multiplies the size of the eyes | 0.6 to 1.6 | 1 |
| `spacing` | Multiplies the distance between the eyes | 0.6 to 1.5 | 1 |
| `colour` | A hex colour. Pale eyes glow in their colour. Dark eyes do not glow. | | `'#ffffff'` |

A number outside its range is clamped to the nearest end. Eyes that are too large or too far apart for the head are made smaller or moved in. A neck that is too wide for a small head is narrowed.

Changing the head keeps the changes to the eyes. A new `head` or `eyes` object replaces the previous one, and the parts you leave out go back to their defaults.

## Colours

```ts
createVisi({
  figure: 'visitor',
  colours: {
    // Rotates every colour around the colour wheel, in degrees.
    turn: 40,
    // Tints every colour towards this one.
    tint: '#3b6cff',
    // Replaces a feeling's colours. List them from the top of the head to the bottom of the body.
    feelings: {
      calm: ['#9fd8ff', '#3b6cff', '#1b2a6b'],
    },
  },
})
```

`turn`, `tint` and `feelings` are all optional. When you use more than one, visi applies a feeling's replacement colours first, then `turn`, then `tint`.

## Presets and state

```ts
const visi = createVisi({
  figure: 'visitor',
  presets: {
    greeting: { feeling: 'delighted', hold: 2 },
    searching: { activity: 'working', spikiness: 0.6 },
  },
})

visi.load('greeting')
visi.load({ feeling: 'curious', activity: 'listening' })
```

`visi.load` applies several changes in one update. It takes the name of a preset or a preset object. A preset can set `feeling`, `hold`, `activity`, `spikiness`, `expressiveness`, `figure`, `head`, `body` and `eyes`.

You can still set any feeling or activity after loading a preset. Save `visi.state` as JSON and pass it to `load` to restore the character. View props, live voice levels, accents and transition settings stay outside this snapshot.

```json
{
  "head": "capsule",
  "headShape": null,
  "body": "slight",
  "eyes": { "size": 1, "spacing": 1, "colour": "#ffffff" },
  "restingMood": { "pleasure": 0, "arousal": 0, "dominance": 0 },
  "feeling": null,
  "activity": "idle",
  "form": "figure",
  "spikiness": 0.3,
  "expressiveness": 1
}
```

`head` is always the name of one of the eight heads. For a custom head it is the name given as `from`, and `headShape` holds `width`, `height` and `roundness`. Otherwise `headShape` is `null`. To copy a custom character, load the whole state, or load `head` and `headShape` together.

`feeling` is `null` while the avatar is in its resting mood. Otherwise it is a point with one extra field, `until`. `until` is a Unix timestamp in milliseconds for when the feeling ends, or `null` if the feeling has no end.

`visi.subscribe(listener)` calls `listener` after every change and returns an unsubscribe function. In React, `useVisi(visi)` returns the current state and re-renders your component when it changes.

## Listening

```ts
visi.listen()
visi.accent('soft-nod')
```

While listening, you can ask for `soft-nod`, `shake`, `tilt` or `glance`. Call `accent` when you want the gesture. Calling it without a name has no effect while listening.

Use `glance` for a quick sideways look. Use [`target`](#gaze) to look at a specific element.

## Speech

Call `speak()` when your agent starts talking. While the audio plays, pass its volume to `voice` and mark stressed words with `accent`.

```ts
visi.speak()

// Call this as the audio plays, with the current volume from 0 to 1.
visi.voice(level)

// Call this when a stressed word starts. The avatar makes one small, quick movement.
visi.accent('hard-nod')
visi.accent('glance', { side: 'left' })
visi.accent('shake', { size: 1.5, speed: 0.8 })

// Call this ahead of the word. The avatar winds up first and the main movement starts 0.3 seconds later.
visi.accent('hard-nod', { lead: 0.3 })
```

When you call `voice`, the avatar moves with the volume of each word. If you never call it, the avatar moves to a rhythm of its own while speaking.

While speaking, all [fifteen accents](#names) are available. Call `visi.accent()` to let visi choose one. Changing activity cancels pending gestures. Accents only play once the figure has returned from the ball.

The settings and their ranges are listed under [Accent settings](#accent-settings).

## Using visi with an agent

`expressTool` creates a tool that a language model can call to show a feeling. It returns a name, a description, a JSON Schema and a `run` function.

The model passes the feeling as three numbers from -1 to 1, named `pleasure`, `arousal` and `dominance`. The description tells the model where each of the eleven named feelings sits on those three axes. The model can also ask for a gesture such as `tilt` or `shake`.

The tool does not set the activity. Your app calls `listen()`, `think()`, `speak()`, `work()` and `idle()` as the conversation moves along.

```ts
import { expressTool } from 'visi-react'

const express = expressTool(visi)
```

Pass `express.name`, `express.description` and `express.schema` to your model provider in the format it expects. When the model calls the tool, pass its input to `express.run`. `run` never throws. It returns a string that you send back to the model as the tool result.

```ts
// When the model calls the tool. Its input looks like { pleasure: 0.8, arousal: 0.6, dominance: -0.4 }.
const result = express.run(input)
// "Showing pleasure 0.8, arousal 0.6, dominance -0.4, nearest to curious."

// As the conversation moves along.
visi.listen()  // the user is talking
visi.think()   // the request has been sent
visi.speak()   // audio playback starts
visi.work()    // another tool is running
visi.idle()    // the reply has finished
```

Run the tool when its input is complete. The feeling applies immediately. Gestures follow the same rules as `accent()`. If the agent is thinking, a gesture is skipped. For a gesture timed to a spoken word, call `accent()` from the playback event.

## What visi handles

- visi draws the avatar and animates changes to its feeling and activity. It handles gaze and plays gestures while listening or speaking.
- A feeling can be given as three numbers, pleasure, arousal and dominance. visi turns them into a look by blending the named feelings near that point.
- For agents there is one tool, created by `expressTool`. A model calls it to set those three numbers, and it can ask for a gesture in the same call.

## What you handle

- What the agent feels is decided outside visi. With `expressTool`, the model picks the numbers. How well it picks depends on the model, its prompt and its settings.
- visi does not record or play audio. Your app measures the volume and passes it to `voice`. It also calls `accent` when a stressed word starts.
- Timing comes from your app. A feeling, an activity or an accent starts when you call its method.
- The fine-tuning is up to you. To make the avatar work well in a product, you choose the character and the resting mood. You also decide how often the feeling changes and how large the accents are.

One test with a realtime voice model compared two settings of the model's thinking effort. At high effort, the feelings the model chose were more accurate and more expressive than at low effort.

## API reference

The package exports ten values and sixteen types.

### Exports

| Export | Description |
|---|---|
| `Visi` | The component that renders a visi |
| `useVisi(visi)` | A hook that returns the current state and re-renders when it changes |
| `createVisi(options)` | Creates a visi and returns an object with its state and its methods |
| `expressTool(visi)` | Creates the tool a language model calls to show a feeling |
| `FEELING_NAMES` | The names of the eleven feelings, as an array |
| `ACTIVITY_NAMES` | The names of the five activities, as an array |
| `ACCENT_NAMES` | The names of the fifteen accents, as an array |
| `FIGURE_NAMES` | The names of the seven figures, as an array |
| `HEAD_NAMES` | The names of the eight heads, as an array |
| `BODY_NAMES` | The names of the seven bodies, as an array |

### Types

| Type | Description |
|---|---|
| `VisiOptions` | The options `createVisi` takes |
| `VisiStore` | The object `createVisi` returns |
| `VisiState` | The type of `visi.state` |
| `Preset` | A set of changes for `load` |
| `Form` | `'figure' \| 'ball'` |
| `AccentSettings` | The settings `accent` takes |
| `Colours` | The type of the `colours` option |
| `ExpressTool` | The object `expressTool` returns |
| `Pad` | A point, `{ pleasure, arousal, dominance }` |
| `Vec` | A pair, `{ x, y }`, for an exact `target`. |
| `FeelingName`, `Activity`, `AccentName`, `FigureName`, `HeadName`, `BodyName` | A string union of the names in each list |

### Options

`createVisi(options)` takes these options.

| Option | Description | Default |
|---|---|---|
| `figure`, or `head` and `body` | The character. `head` is a name or a [custom head](#custom-characters). | Required |
| `eyes` | Changes to the [size, spacing and colour of the eyes](#custom-characters) | The head's own eyes |
| `restingMood` | The feeling the avatar rests in, as a name or a point | `neutral` |
| `spikiness` | How tall the spikes stand, from 0 to 1 | 0.3 |
| `expressiveness` | How strongly feelings and activities move the face, head and shoulders, from 0 to 1 | 1 |
| `ballWhileWorking` | Whether the avatar gathers into a ball while working | `true` |
| `followPointer` | Whether the head and eyes follow the pointer | `true` |
| `colours` | Changes to the feelings' colours | The built-in colours |
| `presets` | Named sets of changes, for `load` | None |

`createVisi` throws if the character is missing, if a name is unknown, or if a part of `head`, `eyes` or `expressiveness` has the wrong type. The error message names the option.

### Methods

`createVisi` returns a visi. It has a `state` property and these methods.

| Method | Description |
|---|---|
| `visi.state` | The current state. It is a new object after every change. |
| `visi.subscribe(listener)` | Calls `listener` after every change. Returns an unsubscribe function. |
| `visi.feel(feeling, { hold, over, settleMotion })` | Set a feeling by name or point. Pass `null` to begin returning to the resting mood. See [feeling options](#feelings). |
| `visi.setRestingMood(mood)` | Changes the resting mood. `mood` is a name or a point. |
| `visi.idle()` | Sets the activity to `idle` |
| `visi.listen()` | Sets the activity to `listening` |
| `visi.think()` | Sets the activity to `thinking` |
| `visi.speak()` | Sets the activity to `speaking` |
| `visi.work()` | Sets the activity to `working`. The ball appears once the work has lasted 0.6 seconds. |
| `visi.accent(kind, settings)` | Plays a gesture. All fifteen are available during speech. [Listening](#listening) accepts four explicit gestures. See [Accent settings](#accent-settings). Throws for an unknown kind or an invalid setting. |
| `visi.voice(level)` | Sets the current volume of the voice, from 0 to 1. `null` returns the avatar to its own speaking rhythm. Any change of activity does the same. The level is not part of the state, and setting it does not call listeners. |
| `visi.form(form)` | Switches the form to `'figure'` or `'ball'` manually |
| `visi.character({ figure, head, body, eyes })` | Changes the character. Any part you leave out stays the same. The feeling stays the same too. Throws for an unknown name or an invalid part. |
| `visi.setSpikiness(spikiness)` | Changes how tall the spikes stand, from 0 to 1 |
| `visi.setExpressiveness(expressiveness)` | Changes how strongly feelings and activities move the face, head and shoulders, from 0 to 1 |
| `visi.load(preset)` | Applies a set of changes in one update. `preset` is a preset's name, a preset object, or a whole state object read from `visi.state`. Throws for an unknown name or an invalid field. |

Calling an activity method when that activity is already set does nothing.

### Accent settings

| Setting | Description | Range |
|---|---|---|
| `size` | How large the movement is, as a multiple of its normal size | 0 to 3 |
| `speed` | How fast it plays. At 2 it takes half as long. | 0.25 to 4 |
| `side` | Which way a sideways movement goes, as the viewer sees it | `'left'` or `'right'` |
| `lead` | Seconds from the call until the main movement starts | 0 to 2 |

Without `side`, each sideways movement goes the opposite way from the previous one.

### State

| Field | Description |
|---|---|
| `head` | The name of the head, or of the head a custom one starts from |
| `headShape` | The width, height and roundness of a custom head, or `null` |
| `body` | The name of the body |
| `eyes` | The size, spacing and colour of the eyes |
| `restingMood` | The resting mood, as a point |
| `feeling` | The feeling currently showing, as a point with `until`, or `null` |
| `activity` | The name of the activity |
| `form` | `'figure'` or `'ball'` |
| `spikiness` | How tall the spikes stand, from 0 to 1 |
| `expressiveness` | How strongly feelings and activities move the face, head and shoulders, from 0 to 1 |

### Props

`<Visi>` takes these props.

| Prop | Description |
|---|---|
| `visi` | The visi to render |
| `target` | A React ref to a DOM element or a fixed `{ x, y }` turn. Clear with `null` or omit to use the pointer setting. |
| `framing` | `"bust"` (default) or `"face"` for a close crop. |
| `still` | Renders still frames. The avatar does not animate, blink or follow the pointer. |
| `className`, `style` | Passed to the canvas element |
| `label` | The accessible label a screen reader reads for the canvas |

The default `label` is "A figure with two glowing eyes". When the eyes are too dark to glow it is "A figure with two dark eyes".

When the user's system asks for reduced motion, the component renders still frames.

### The agent tool

`expressTool(visi)` returns an object with these properties.

| Property | Description |
|---|---|
| `name` | The tool's name, `express` |
| `description` | Text that tells the model what the tool does and when to call it |
| `schema` | The tool's input, as JSON Schema |
| `run(input)` | Shows what the model sent and returns a string for the model. `input` is an object or a JSON string. It never throws. |

The model sends these fields.

| Field | Description | Range |
|---|---|---|
| `pleasure` | How pleasant the feeling is | -1 to 1 |
| `arousal` | How alert or excited it is | -1 to 1 |
| `dominance` | How in control it is | -1 to 1 |
| `hold` | Seconds the feeling shows before the avatar returns to its resting mood. Without it, the feeling stays until the next call. | 0.3 to 60 |
| `gesture` | One accent when the tool runs. Listening accepts `soft-nod`, `shake`, `tilt` or `glance`. Speaking accepts all fifteen. | A name in `ACCENT_NAMES` |

The three numbers are required. A number outside its range is clamped to the nearest end.

### Names

| Export | Names |
|---|---|
| `FEELING_NAMES` | `calm`, `warm`, `curious`, `unsure`, `delighted`, `startled`, `angry`, `deflated`, `docile`, `disdainful`, `neutral` |
| `ACTIVITY_NAMES` | `idle`, `listening`, `thinking`, `speaking`, `working` |
| `ACCENT_NAMES` | `up-nod`, `hard-nod`, `soft-nod`, `small-beat`, `eye-lead`, `body-lift`, `reverse`, `gap`, `hold`, `take`, `shake`, `tilt`, `look-away`, `glance`, `lean-in` |
| `FIGURE_NAMES` | `keeper`, `visitor`, `sprout`, `sentinel`, `lantern`, `flame`, `warden` |
| `HEAD_NAMES` | `small`, `capsule`, `big`, `block`, `pebble`, `drop`, `dome`, `loaf` |
| `BODY_NAMES` | `mountain`, `column`, `square`, `longneck`, `slight`, `shrug`, `taper` |

## Development

```sh
npm ci
npm test              # runs the library's tests
npm run typecheck
npm run build         # builds the library into dist
npm run test:package  # builds, then loads the package the way an app that installed it would
```

The tests run the TypeScript source directly in Node. They pass on Node 24.

## Licence

MIT.

Inspired by [Alan's humanoid character](https://x.com/alanomrv/status/2130294575193641092).
