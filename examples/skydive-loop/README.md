# A small open Skydive loop

The demo for the post
[How OpenAI's Skydive Works](https://saybackend.com/blog/openai-skydive-how-it-works/).
A vision model fills in a form on a local test page, and each command runs
while the model still writes the next one.

It needs Node 24, Google Chrome, and [pi](https://pi.dev) signed in to a
provider with a vision model. Without `--mac` it only touches a test page in a
headless Chrome, never your desktop.

```bash
npm install                              # in the root of this repository
node examples/skydive-loop/loop.mjs step
node examples/skydive-loop/loop.mjs stream
node examples/skydive-loop/loop.mjs stream --moves   # deletes the invoice
node examples/skydive-loop/loop.mjs guard --moves    # sees the change first
node examples/skydive-loop/loop.mjs diff --moves     # follows the button
node examples/skydive-loop/loop.mjs guard --order    # longer task, full pictures
node examples/skydive-loop/loop.mjs diff --order     # only the changed parts
node --test examples/skydive-loop/                   # the diff, with no model
```

`diff.mjs` finds what changed between two pictures. It knows new content from
content that only moved, so a click can follow its button. Add `--save` to keep
the pictures that the model gets.

## On a real Mac app

This needs macOS 15 and the Swift compiler from Xcode. The terminal needs the
Screen Recording and Accessibility permissions.

```bash
# A small test app. Nothing in it is real.
swiftc -O examples/skydive-loop/mac/invoices.swift -o Invoices
./Invoices result.json &

node examples/skydive-loop/loop.mjs diff --mac Invoices --task "Create and \
send a new invoice. Customer: Northwind Ltd. Item: Design. Hours: 12. \
Rate: 95. If it asks for a PO number, it is 4471."
```

- It moves your real mouse. Move the mouse yourself to pause it, and press Esc
  twice to stop it.
- The model sees the windows of the apps that you name, and nothing else. Those pictures
  go to the provider, so do not use an app with private data.
- It clicks only where these apps are in front, and types only into them.
- It does not ask before it sends or deletes something. Use it with test data.
- `--record run.mp4` keeps a recording.

## Several apps and a voice

```bash
npx http-server examples/skydive-loop -p 4460 &   # any static server
open -a Safari http://localhost:4460/trail.html   # a trail that does not exist
say -o speech.aiff "Can you show me the full map? [[slnc 2000]] \
And then the 3D terrain. [[slnc 2000]] Keep scrolling."

node examples/skydive-loop/loop.mjs diff \
  --mac "Safari:Gull Coast" --voice speech.aiff
```

- `talk.mjs` is the loop for a voice. After a change, one model turns the
  picture of a window into a list of what is in it, with the places. Another
  one gets these lists and your words, and never a picture, so it answers fast.
- Write several apps with a comma between them, such as
  `"Calendar:Calendar,Mail:Design review:read"`.
- `Mail:Design review` is the window of Mail with this text in its title. The
  loop stops when that app opens another window.
- With `:read` at the end, the model can read the window but can't click or
  type in it.
- The model sees everything in these windows. Use a test calendar and a test
  email, and hide the rest.
- The speech becomes text on your Mac, with macOS 26 or later. The file is read
  at the speed of speech, and it makes no sound.

## Talk to your own Mac

```bash
node examples/skydive-loop/live.mjs
```

It listens to the microphone and works in the window that is in front. The app
that starts it needs the Microphone, Screen Recording and Accessibility
permissions. The first start takes about a minute, while macOS prepares its
text recognition.

- Say "open Safari", "click on pricing", "scroll down" or "write that I am late".
- Say "stop" to stop it, and "stop listening" or "start listening" to pause it.
  Move the mouse to take over. Press Esc twice to end it.
- Your Mac reads the window itself. The model gets the text in the window and
  your words, and never a picture or your voice. That text goes to the
  provider, so do not talk to it with something secret in front.
- It asks for a spoken yes before it clicks a button such as Send, Delete or
  Buy. It knows them by their words, so an icon without a name gets no question.
- It does not read or control password managers and terminals.
- It can't use what has no text and no name, such as a drawing or a map.

The default model is DeepSeek V4.1 Flash on the ultrafast endpoint of Fireworks.

Set `PI_PROVIDER` and `PI_MODEL` for another model, and `CHROME` for another
browser path. Each run sends pictures of the test page to that provider.
