# Builds premium.css from premium.src.css, embedding Plus Jakarta Sans (SIL OFL) so it works offline.
import base64, os
here = os.path.dirname(os.path.abspath(__file__))
faces = ""
for w in (400, 500, 600, 700, 800):
    b = base64.b64encode(open(os.path.join(here, "fonts", f"plus-jakarta-sans-latin-{w}-normal.woff2"), "rb").read()).decode()
    faces += ("@font-face{font-family:'Plus Jakarta Sans';font-style:normal;font-display:swap;font-weight:%d;"
              "src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+20B9,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}\n") % (w, b)
src = open(os.path.join(here, "premium.src.css"), encoding="utf-8").read()
open(os.path.join(here, "premium.css"), "w", encoding="utf-8").write("/*pm-keep*/\n" + faces + src)
print("premium.css", os.path.getsize(os.path.join(here, "premium.css")))
