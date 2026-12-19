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
- The model sees the windows of this one app, and nothing else. Those pictures
  go to the provider, so do not use an app with private data.
- It clicks only where this app is in front, and types only into this app.
- It does not ask before it sends or deletes something. Use it with test data.
- `--record run.mp4` keeps a recording.

Set `PI_PROVIDER` and `PI_MODEL` for another model, and `CHROME` for another
browser path. Each run sends pictures of the test page to that provider.
