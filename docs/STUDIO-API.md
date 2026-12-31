# VYRON widget API (version 1)

A widget is one JSON object: a list of things to draw. It holds **no code**, so installing one never runs a program.
Open **VYRON Studio** (right-click the desktop) → **Code** to write one with live errors, a preview, test values and a list of what every expression currently gives.

```
WIDGET (version 1)
{ "format": "vyron.widget", "version": 1,
  "id": "my-widget", "name": "My widget", "author": "", "license": "", "description": "",
  "width": 260, "height": 160,
  "permissions": [], "vars": {}, "elements": [] }

ELEMENTS  every one has: id, type, x, y, w, h, and optional "show" (expression)
text      text, size, align (start|center|end), bold, color
image     src (data:image/png|jpeg|webp only), radius, alpha
icon      icon, color, action
button    text, size, color, radius, alpha, action
shape     shape (rect|circle|line), color, radius, alpha
graph     value (expression), max, color
progress  value (expression), max, style (bar|ring), color
clock     face (digital|analog), seconds, hour24, size, color
toggle    var, text, color
slider    var, min, max, color
use       component (id of another component, 3 levels at most)

ACTIONS
{"do":"add","var":"count","by":1}
{"do":"set","var":"count","value":"min(var.count + 1, 10)"}
{"do":"toggle","var":"on"}
{"do":"media","key":"play"}        (play|next|prev, needs "media")

EXPRESSIONS  in {braces} inside text, or alone in value/show
values    time hour minute second day month year weekday date
          cpu ram gpu disk (percent)  down up (bytes per second)
          battery (percent) charging
your own  var.name
signs     + - * / %  == != < > <= >=  && || !  a ? b : c
functions min max round floor ceil abs pad upper lower size

PERMISSIONS
system.cpu system.ram system.gpu system.storage system.net system.battery media

There is no JavaScript, no web address, and no file path anywhere in a widget.
```

## Example

```json
{
  "format": "vyron.widget", "version": 1,
  "id": "cpu-light", "name": "CPU light",
  "width": 200, "height": 100,
  "permissions": ["system.cpu"], "vars": {},
  "elements": [
    { "id": "t", "type": "text", "x": 0, "y": 20, "w": 200, "h": 30, "text": "CPU {cpu}%", "align": "center", "size": 22 },
    { "id": "hot", "type": "text", "x": 0, "y": 60, "w": 200, "h": 24, "text": "Busy", "align": "center", "color": "#ff8a80", "show": "cpu > 80" }
  ]
}
```

## Limits

80 elements, 20 values and 6 nested components per widget; 3 levels of nesting; pictures under 220 KB (PNG, JPEG, WebP).

## Packages (`.vyronpkg`)

A package holds widgets, one theme, or a desktop layout, plus the components they need. It carries a SHA-256 of its content: a damaged or edited file is refused. The hash does **not** prove who made it. Before anything is kept, VYRON shows the author, the license and the permissions asked for. Notes, tasks and chosen files are never exported.
