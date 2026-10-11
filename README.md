# lifeguard-matrix

**Lifeguard Matrix Builder**: `matrix.html` is a single self-contained file. Double-click it to open in a browser. It makes no network calls and stores nothing.

Enter the day's pool times, parties, Women's Only sessions and staff, then press **Build matrix**. The page opens with the test day loaded as an example.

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
