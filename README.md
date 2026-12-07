# lifeguard-matrix
Built to replace a manual process of producing a leisure centre's daily lifeguard cover matrix, which took about 20 minutes. It checks staffing against pool sessions, flags understaffed times and calculates the minimum extra cover hours needed. Built with Claude Code after asking my manager what would help.

**Try it:** [open the live tool](https://dmarzina.github.io/lifeguard-matrix/matrix.html)
<img width="1920" height="979" alt="screenshot" src="https://github.com/user-attachments/assets/471734a8-6bf1-4791-9662-796e0bc7f847" />


**Lifeguard Matrix Builder**: `matrix.html` is a single self-contained file. Double-click it to open in a browser. It makes no network calls and stores nothing.

The page opens on today's day with that day's preset times and an empty staff box. Enter the staff (and any changes to pool times, parties or Women's Only sessions), then press **Build matrix**. **Load example day** loads the test day.

- **Save these times as the default for this day** remembers the centre, pool, party and W/O fields for that weekday, in this browser only. Staff names and shifts are never stored. **Reset to built-in defaults** removes the saved times.

- Click any cell to change its label, including cells outside a listed shift (counted as extra hours). The flags are re-checked after each edit.
- Edit initials and shift times in place in the matrix, and add or delete staff rows. This never regenerates the rota; only **Build matrix** does.
- **Copy matrix** copies the table with its colours so it pastes into Excel.
- **Print** prints landscape on one page, without the input panel.

## Adjusting the rules
All rule settings and weights are at the top of the engine block in `matrix.html` (`MAX_POOLSIDE`, `W = {...}`), with comments.

## Test
```
node tests/test-day.js
```
This runs the Saturday test day through the same engine code, prints the matrix and flags, and checks the acceptance checks.
