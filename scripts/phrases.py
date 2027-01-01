"""Collects every English label for translators: python3 scripts/phrases.py"""
import json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
found = set()
text = r"'((?:[^'\\\n]|\\.)*)'"
for file in root.glob('src/**/*.ts*'):
    if file.name == 'phrases.ts':
        continue
    source = file.read_text()
    for english, _ in re.findall(r"\bt\(\s*" + text + r",\s*" + text, source):
        found.add(english)
    if file.name == 'arabic.ts':
        found.update(re.findall(r"^\s*" + text + r":", source.split('export const PATTERNS')[0], re.M))
clean = sorted(s.replace("\\'", "'") for s in found if re.search('[A-Za-z]', s))
(root / 'src/system/phrases.ts').write_text('/* Written by scripts/phrases.py */\nexport const PHRASES: string[] = ' + json.dumps(clean, ensure_ascii=False) + ';\n')
print(len(clean), 'phrases')
