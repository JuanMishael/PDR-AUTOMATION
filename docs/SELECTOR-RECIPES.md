# Selector & Interaction Recipes

Practical patterns for tricky elements that come up in real apps (eBIMS and friends).
Reach for these when the **Pick** tool grabs something brittle, or when a plain
Click/Fill doesn't behave.

---

## jQuery UI autocomplete (suggestion dropdowns)

**Symptom:** You type into a search box, a dropdown of suggestions appears, and the
item you want has an `id` like `ui-id-73`. That id is **auto-generated and changes on
every search**, so never target it — and don't use **Pick** here, because Pick will
capture the dead id.

```html
<ul id="ui-id-1" class="ui-menu ui-autocomplete ...">
  <li class="ui-menu-item">
    <div id="ui-id-73" class="ui-menu-item-wrapper">TAGAYTAY CITY CAVITE</div>
  </li>
  ...
</ul>
```

**Anchor on the visible text instead** — that's the only stable thing:

```
.ui-autocomplete .ui-menu-item-wrapper:text-is("TAGAYTAY CITY CAVITE")
```

- `:text-is(...)` is an **exact** match. Use it (not plain `text=` "contains") because
  the label you want is often a substring of longer rows
  (e.g. `BGY KAYBAGAL EAST TAGAYTAY CITY CAVITE`). Exact match lands on the standalone row only.
- Scoping to `.ui-autocomplete` keeps the match inside the dropdown.
- Simpler unscoped equivalent: `text="TAGAYTAY CITY CAVITE"` (quotes = exact in Playwright).

**Recommended step sequence** (the dropdown is `display:none` and populated async):

```
When  →  Fill Input         #searchBox = "TAGAYTAY CITY CAVITE"
When  →  Wait for Selector  .ui-autocomplete .ui-menu-item-wrapper:text-is("TAGAYTAY CITY CAVITE")
When  →  Click              .ui-autocomplete .ui-menu-item-wrapper:text-is("TAGAYTAY CITY CAVITE")
```

The middle **Wait for Selector** step matters — it waits for that exact row to render
before clicking, instead of clicking into an empty/loading dropdown.

**Gotchas:**
- The menu **closes on blur** — don't put anything that moves focus between the Fill and the Click.
- If a plain Click doesn't register, turn on **Dispatch DOM event** on the Click step
  (jQuery UI menus sometimes need the raw DOM event), or use **Hover → Click**.

---

## Checkboxes that must be ON before the flow continues

**Symptom:** A checkbox is sometimes already checked, sometimes not, and the workflow
breaks if it's off. You don't want to verify it — you want to *guarantee* it.

Use the **Set Checkbox** action (Interaction category), not an assertion and not a raw
Click. It maps to Playwright's idempotent `setChecked()`: it only toggles if the box
isn't already in the desired state, then no-ops — so the flow continues regardless of
starting state.

```
When  →  Set Checkbox  #pchild425  → Should end up checked? ✅
```

- Use **Assert Checked** only when you want to *prove* state (it's allowed to fail);
  use **Set Checkbox** when you want to *ensure* state (flow-safe, never fails on state).
- It has a **Wait before (ms)** field for boxes that render a beat late or sit behind a modal animation.

---

## Asserting a transient toast / confirmation modal

**Symptom:** A success message ("Successfully created!") flashes in a modal after a Save,
then auto-dismisses. **Assert Text** fails even though you saw the message — either it
times out, or it reports a received value like `" × "` (just the modal's close button).

**Why it's tricky** — two timing walls, on a message that only lives ~2 seconds:

```js
// shown deep inside nested AJAX success callbacks, then auto-hidden:
$('#CONFIRMATIONMODALMESSAGE').append('<strong><center>' + LABEL + '</center></strong>');
setTimeout(function () { $('#CONFIRMATIONMODALMESSAGE').empty(); ... }, 2000);
```

- **Calm playback ON** → the assert first waits for the *whole* network chain to go quiet.
  By the time it looks, the 2s timer already emptied the message → miss.
- **Calm playback ON, default 5s wait** → if the network chain is slow (e.g. two sequential
  round-trips before the toast shows), the toast appears *after* the assert's 5s window → miss,
  reported as `" × "` (the message node was empty the whole time).

**Recipe** — make the assert poll across the chain and latch on the first match:

```
When  →  Click        (Save)
When  →  Assert Text   #CONFIRMATIONMODALMESSAGE  contains "Successfully created!"
                       ☑ Skip calm-playback wait on this step   (_noSettle)
                       Max wait (ms): 15000
```

- **Tick "Skip calm-playback wait" (`_noSettle`)** on the *assert* step so it starts polling the
  instant Save is clicked — not after the network settles past the toast's life.
- **Set Max wait** above the default 5000 (try 15000) so the poll window spans "slow chain →
  toast appears → 2s life". The assert passes the moment the text shows, even though it vanishes after.
- **Target the message node's own id** (`#CONFIRMATIONMODALMESSAGE`), not a deep
  `div:nth-of-type(2) > p > strong > center` path — the chain breaks on any Bootstrap reflow,
  and `#MODALCONFIRMATION` (the parent) drags in the `×` close button.

**Still failing at a generous Max wait (e.g. 20000)?** Then it's *not* timing — the toast
genuinely never showed. Many of these messages are hardcoded on a success branch
(`if (FEATID != "") { ... show toast ... }`) with inner errors swallowed, so the toast can be
skipped while everything returns 200. In that case assert the **network response** in the
per-step network trace instead of the toast — it's the real signal.

---

## Sometimes-present elements (cookie banner, "new feature" popup)

**Symptom:** An element shows up *some* runs but not others — a cookie consent bar, a
"what's new" modal, an interstitial. A plain **Click** on it fails hard the runs it isn't there,
and you can't just delete the step because it *is* there sometimes.

Use an **If block** (Flow category) so the click only runs when the thing is actually present:

```
🔀 IF ( visible: .cookie-banner )
      Click   .cookie-banner button:has-text("Accept")
⎇ END IF
Fill  #user-name = {{Login.user-name}}
```

- The condition is evaluated **live** at run time — a missing element is simply *false*, never an
  error, so the body is skipped cleanly and the run continues.
- Add **⎇ Else** only if you need the other branch (e.g. a different path when a trial banner shows).
- For an element that renders a beat late, set the condition's **wait-for (ms)** so it polls briefly
  before deciding, instead of checking the instant the page loads.
- It's **binary** on purpose — one condition, run/skip. Nest If-blocks for compound logic rather than
  reaching for a third branch.

---

## Brittle selectors that drift between builds → self-healing

**Symptom:** A selector that worked last sprint stops matching after a front-end change — a
class got renamed, a wrapper `div` was added, an `id` changed — even though the element is
visibly right there.

When you capture a selector with **🎯 Pick**, the tool now also stores a few *validated*
alternative selectors for the same element (a `🩹 N self-healing fallbacks` badge shows under
the field). At run time the primary is tried **alongside** those fallbacks, so if the primary
drifts, an alternative (by id / test-id / name / aria / text / structure) still finds the element.
It applies to clicks **and** fill/type/select.

- Nothing to configure — just **Pick** rather than hand-typing, and the chain is captured for you.
- You can still add a manual **Alt Selector** on click steps; it's tried first, ahead of the auto chain.
- Prefer the **✎ edit-data** popover on a `{{token}}` value to change *what a step types*; self-healing
  is about *finding the element*, not the data.
- When a fallback rescues a step, the run log says so: `🩹 … matched nothing, healed via fallback #1 (…).
  Update the step's selector.` The step still passes, so re-**Pick** whatever that line names.

---

## Values the app generates for you (order #, reference, computed total)

**Symptom:** The app creates a value you can't know in advance — a reference number on the
confirmation screen — and a later step (or a search, or an assertion) needs *that* value.
There's nothing to hard-code and nothing in Test Data that can hold it.

Use **📌 Capture Value** (Variables category), then use the variable like any token:

```
Click        button:has-text("Submit")
📌 Capture   orderId  ←  text of  .confirmation .ref-no
Navigate     /orders
Fill         #search = {{var.orderId}}
Assert Text  .order-header = {{var.orderId}}
```

- **Take the**: `text` (element text), `value` (what's in an input), `attribute` (+ attribute name),
  `url`, or `js` for an expression. Whitespace is trimmed — page text arrives full of layout newlines.
- The run log shows `📌 {{var.orderId}} = ORD-1234`, so you can see what was captured, not guess.
- Works in **If conditions** too — capture a value, then branch on whether the page still shows it.
- A typo'd `{{var.ordreId}}` is left **visible** in the field rather than silently blanking, which is
  how you spot it in the log instead of debugging an empty search box.
- Variables live for **one run**. That's deliberate: a value scraped off the UI is only true right
  now, and a saved-and-stale one would let a broken test pass. (The API profile's variable store *is*
  persistent — different job: tokens outlive a request.)

If the value needs real computing — string surgery, arithmetic across two elements — use
**⚡ Custom Code** and write to the same store:

```js
const total = await page.locator('.grand-total').innerText()
vars.total = String(Number(total.replace(/[^0-9.]/g, '')) * 100)
```

Keep that rare. A **Capture Value** card is readable by a tester who doesn't write code; a code block
is only readable by whoever wrote it — and a syntax error in one fails the whole run, not just its step.

---

## Elements with no id, no name, no test-id

**Symptom:** The thing you need to click has nothing unique on it. Its classes are shared
with every other button on the page. **Pick** tries a `title`, `placeholder`, `alt`, or inline `onclick`
first, but with none of those it falls back to a long `div:nth-child(3) > div > button:nth-child(2)` path
that breaks on the next layout tweak.

```html
<button class="btn btn-danger pull-left" onclick="Restoredef(),SESSION()" title="Restore To Default">
<button class="btn pull-right" onclick="CloseLayer(),SESSION()">
  <i class="fa fa-times" aria-hidden="true"></i>
</button>
```

Both buttons share `btn`. Neither has an id. Work down this list and stop at the first one
that's unique — the higher the rung, the longer the selector survives:

| # | Anchor on | Selector | Use when |
|---|-----------|----------|----------|
| 1 | Visible text | `button:has-text("Save")` | The button has a text label |
| 2 | An attribute that means something | `button[title="Restore To Default"]` | There's a `title`, `aria-label`, `placeholder`, `value`, `href`, `data-*` |
| 3 | The inline handler | `button[onclick^="CloseLayer"]` | Legacy pages that wire `onclick=` in markup |
| 4 | A child icon | `button:has(i.fa-times)` | Icon-only buttons (Font Awesome, Material icons) |
| 5 | A stable parent | `#MODALLAYER button.pull-right` | The element is generic but its container isn't |
| 6 | Position, last resort | `.modal-footer button:nth-child(2)` | Nothing above applies — expect to re-do this |

For the close button above, **`button[onclick^="CloseLayer"]`** is the pick: the handler name
is real application code, so it changes far less often than a class or a DOM position.

**Attribute matching cheatsheet:**

| Syntax | Means |
|--------|-------|
| `[onclick="CloseLayer(),SESSION()"]` | exactly this |
| `[onclick^="CloseLayer"]` | starts with |
| `[onclick$="SESSION()"]` | ends with |
| `[onclick*="CloseLayer"]` | contains anywhere |
| `[title="Save" i]` | case-insensitive |

Use `^=` or `*=` on `onclick` — the full handler string often carries arguments that differ
between rows (`Delete(42)`), and prefix matching ignores them.

**Rules of thumb:**

- **Target the element that carries the handler**, not what's inside it. Click the `<button>`,
  not the `<i>` icon — and never the `::before` pseudo-element, which can't be clicked at all.
- **Skip presentational classes.** `btn`, `pull-right`, `col-md-4`, `active` describe how it
  looks; they get restyled. `onclick`, `name`, `title`, `data-*` describe what it *is*.
- **Don't chain more than two levels.** `.modal > div > div > button` is a ticking clock;
  `#MODALLAYER button[onclick^="Close"]` says the same thing and survives a wrapper `div`.
- **Combine two weak hooks into one strong one** when neither is unique alone:
  `button.pull-right:has(i.fa-times)`.
- Text and `:has-text()` are **substring, case-insensitive** matches; quote for exact:
  `button:text-is("Save")`.
- Put your second-best guess in **Alt Selector** on the step. It's tried first if the primary
  misses, and costs nothing when the primary works.
- **Pick** stores self-healing fallbacks automatically — prefer it over hand-typing even here,
  then hand-edit the primary up to a better rung if Pick chose a positional path.

**Don't turn on Dispatch DOM event just because the element looks unusual.** An inline
`onclick=` fires on a normal click. Reach for that toggle only after a plain click has
actually failed — see the jQuery UI section above.

---

## Naming a map layer (Assert Map Layer)

**Symptom:** The layer tree clearly says **Pole Inventory**, you type that into
**Assert Map Layer**, and the run comes back with:

```
Layer Pole Inventory is not on the map.
Layers on the map: 0, LAYERGROUP1, 3, 2, 4, 5, 6, 706214, MEASURE, Polygon, …
```

The tree label is written by the app's own sidebar code. It usually isn't stored on the
OpenLayers layer object at all, so the check has nothing to match it against. You have to name
the layer the way the *map* knows it, not the way the screen shows it.

### Let the recorder name it

Easiest of all: **record the toggle**. When a click switches a layer on or off, the recorder adds
an **Assert Map Layer** step with an **✨ auto** badge, already filled in with a name the map
answers to. It works that name out by comparing what the map draws before and after your click, so
you never have to find it. Delete the step if the toggle wasn't what you were testing.

It stays quiet when it can't be sure: a zoom (which repaints everything), a click that changes
nothing on the map, or a change it can't name confidently.

### Ask for it yourself: Assert ▾ → a map layer

The suggestion can only appear when the click itself changes what the map paints. Many layers
only draw past a certain zoom (the ⊘ in the tree), so ticking one while zoomed out paints
nothing — correctly, nothing is suggested, and a check added there would fail anyway.

So do it in the order the check has to be true in:

1. Tick the layer.
2. **Zoom in until you can see it.**
3. On the recorder bar: **✓ Assert ▾ → 🗺 A map layer is drawing**.
4. Pick your layer from the list — that list *is* what the map is painting at this moment, so
   anything on it is a check that passes right now.

If the list says *"Nothing is painting"*, you are not yet at a zoom where that layer draws —
which is exactly what the step would have told you on the next run.

The step is added set to **is drawing**. For the opposite check ("this layer must be off"),
flip the toggle on the step card afterwards.

### Find the name without guessing

Adding the step by hand instead? Don't hunt for the name — make the step fail on purpose and read
the answer:

1. Add **Assert Map Layer** with a nonsense name — `zzz` works.
2. Run the scenario.
3. The failure lists every name the map will answer to. Copy the right one back into the step.

That list is the whole vocabulary: layer names, group names, and service names.

### The three kinds of name

The question the check asks depends on *which* kind you typed.

| You typed | Example | Passes when |
|---|---|---|
| A layer's own name | `FOC PRIMARY AERIAL` | **that layer** is drawing. Matching is substring and case-insensitive, so if your text hits two layers, **both** have to draw — otherwise there's no telling which one you meant |
| A group (branch) node | `LCP`, `FTTH` | **anything under it** draws. One tick in the tree is one question; sub-layers are routinely off and that's normal |
| A service name from the endpoint URL | `POLE_INV1` | **anything from that service** draws — see below |

### ArcGIS / WMS services

An ArcGIS MapServer gives you very little to work with. A real example:

```
https://host.example/arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer
                                           └─────────┬───────┘
                                        the only readable name
```

- The layer's `id` is often **shared by every layer of the service** (`LAYERGROUP1` on all 39 of
  them). Typing that is a guaranteed red — it's a layer name, so all 39 would have to draw.
- Sub-layers are identified by a **numeric index** (`0`, `3`, `4`) — the `LAYERS` parameter.
  Nothing a person would recognise.
- So the **service name in the URL** is what to type. A substring is enough: `POLE_INV1`.

One tick in the tree can switch on several sub-layers of one service, and leave dozens of others
off. That's why a service name passes when *any* of its layers draws — demanding all of them
would fail on a perfectly healthy map.

**The trade-off:** a service name proves *"something from Pole Inventory drew"*, not *"the right
sub-layers drew"*. When you need that precision, pair the step with **Assert Map Changed**, which
compares actual pixels.

### Ticked but not drawing

The check fails a layer that is switched on but painting nothing, and says which rule stopped it:

| Reason in the failure | What to do |
|---|---|
| `switched off` | The toggle didn't take. Real finding |
| `inside a group that is switched off` | The parent node in the tree is off, not this layer |
| `fully transparent` | Opacity is at 0 — usually a slider, not a bug in your test |
| `outside its zoom range: draws above z14, the map is at z10` | Add a **Map Zoom** step before the assert |

That last one is the common one. Many trees show a **⊘** next to a layer that won't render at the
current zoom — same condition.

> **Zoom bounds are exclusive at the bottom.** OpenLayers draws when `zoom > minZoom`. A layer with
> `minZoom 14` does **not** draw at exactly z14 — zoom to 15.

### Rules of thumb

- **Toggle, assert, then zoom.** A zoom between the toggle and the assert changes which layers
  render, so the step answers a different question than the one you meant to ask.
- **Assert both directions.** Tick → assert on, untick → assert off. Asserting "on" alone passes
  for a layer that was already on before your test touched it.
- **Asserting OFF passes when the layer isn't in the tree at all.** Some apps remove a layer on
  toggle-off instead of hiding it; both count as off.
- **Leave _Map global name_ blank.** It only matters if the page doesn't expose its map as
  `window.map`, and the check scans the page's globals before giving up anyway.
- A layer toggle usually sends **no network request** — the tiles are already cached, so the
  identical URL never leaves the browser. Use this check, not **Assert Request Succeeded**, for
  toggles.
