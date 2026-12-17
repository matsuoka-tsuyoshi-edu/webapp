import re

files = ['js/shapes.js', 'js/animator.js', 'js/zip.js', 'js/stage-manager.js', 'js/timeline.js', 'js/stage.js', 'js/app.js']
bundled = []

for fpath in files:
    with open(fpath, 'r', encoding='utf-8') as f:
        code = f.read()
    # import 文の除去
    code = re.sub(r"import\s+.*?from\s+['\"][^'\"]+['\"];?\s*", "", code)
    # export 文の除去
    code = re.sub(r"\bexport\s+(default\s+)?", "", code)
    bundled.append(f"// === {fpath} ===\n" + code)

bundle_code = "\n\n".join(bundled)

with open('js/bundle.js', 'w', encoding='utf-8') as f:
    f.write(bundle_code)

print("bundle.js successfully created. Length:", len(bundle_code))
