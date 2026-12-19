# A small open Skydive loop

The demo for the post
[How OpenAI's Skydive Works](https://saybackend.com/blog/openai-skydive-how-it-works/).
A vision model fills in a form on a local test page, and each command runs
while the model still writes the next one.

It needs Node 24, Google Chrome, and [pi](https://pi.dev) signed in to a
provider with a vision model. It only touches `page.html` in a headless
Chrome, never your desktop.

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

Set `PI_PROVIDER` and `PI_MODEL` for another model, and `CHROME` for another
browser path. Each run sends pictures of the test page to that provider.
