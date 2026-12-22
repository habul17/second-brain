// pnpm check:design: finds screens that draw their own look instead of using the design system (DESIGN.md).
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

const RULES = [
  { find: /\btext-\[(?!var)[\d.]/, say: "One-off text size. Use type-display, type-title, type-heading, type-reading, text-lg, text-base or text-sm." },
  { find: /\brounded-(\[|xl|2xl|3xl)/, say: "One-off corner. Use rounded-lg (rounded-full for a round icon)." },
  { find: /\bmax-w-\[\d+px\]/, say: "One-off page width. Use max-w-md, max-w-read or max-w-5xl." },
  { find: /\bfont-(semibold|bold|extrabold|black)\b/, say: "Too heavy. Lexend uses regular and font-medium only." },
  { find: /\btracking-wider\b|\buppercase\b/, say: "Shouting label. Use GroupLabel." },
  { find: /\btransition-all\b|\bbackdrop-blur/, say: "Slow to draw. Animate opacity, transform or colours only, and don't blur." },
  { find: /from "motion/, say: "Animation library. Use the enter, enter-up, enter-side or press classes." },
  { find: /\bshadow-(sm|md|lg|xl)\b/, say: "Shadow on a hand-made box. Pop-ups and menus get their look from components/pen.ts." },
  { find: /text-muted-foreground(?! transition-colors hover:text-foreground aria).*[^-]hover:text-foreground/, say: "Hand-made quiet link. Use QuietButton or TextLink.", except: ["components/tab-bar.tsx", "components/kit.tsx", "components/tree/topic-tree.tsx", "components/editor/note-editor.tsx", "components/review/card-review.tsx"] },
  { find: /<DialogDescription>|\bhint="[^"]{20}|<p className="[^"]*text-muted-foreground[^"]*">(Tip|Tap|Click|Drag|You can|This lets)\b/, say: "An explanation on the page. Put it behind the i: Info or WithInfo.", except: ["components/review/card-review.tsx"] },
  { find: /<h1\b/, say: "Hand-made page title. Use PageTitle.", except: ["components/kit.tsx", "components/auth-forms.tsx"] },
  { find: /<Loader2\b/, say: "Hand-made spinner. Use Spinner, or busy on a PenButton.", except: ["components/kit.tsx"] },
  { find: /components\/ui\/(button|input|card|badge|separator|checkbox|progress|tabs|tooltip|label)"/, say: "A second set of buttons and boxes. Use components/kit." },
  { find: /<Outline\b/, say: "Hand-made pen button. Use PenButton.", except: ["components/kit.tsx", "components/review/problem-card.tsx"] },
  { find: /(bg|text|border)-(zinc|gray|slate|neutral|red|green|blue|yellow|amber)-\d/, say: "A colour from outside the theme. Use foreground, muted-foreground, mark, good or bad." },
]

// Not part of the app's screens: shadcn's base parts, my mockups, and old files nothing opens any more.
const SKIP = [/\/components\/ui\//, /\(preview\)/, /components\/(code-block|flashcards)\.tsx$/, /components\/note\/note-(menu|shell)\.tsx$/]

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "src"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f.endsWith(".tsx") && existsSync(f) && !SKIP.some((s) => s.test(f)))

let found = 0
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const { find, say, except = [] } of RULES) {
        if (!find.test(line) || except.some((e) => file.endsWith(e))) continue
        found++
        console.log(`${file}:${i + 1}  ${say}\n    ${line.trim().slice(0, 140)}`)
      }
    })
}
console.log(found ? `\n${found} to fix. The rules are in DESIGN.md.` : `${files.length} files follow the design system.`)
process.exit(found ? 1 : 0)
