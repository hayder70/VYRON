/** The developer reference, shown inside Studio. docs/STUDIO-API.md says the same at more length. */
export const REFERENCE = `WIDGET (version 1)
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

There is no JavaScript, no web address, and no file path anywhere in a widget.`;
