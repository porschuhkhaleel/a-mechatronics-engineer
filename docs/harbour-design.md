# Works 2, at the harbour: design and plan

Agreed with the player on 2026-12-26. Belongs to [lead-design.md](lead-design.md).

**Why:** the last rank used the rooms and machines of the ranks before it. It should feel like a new place, and there should be a way out when time runs away.

## The place
Works 2 of Schicht & Sons, at the quay, at night: a tall hall of corrugated steel, big windows, cranes and a ship outside, steel walkways, cold blue light. The ship takes the place of the lorry: it leaves when the time is up, and it can be seen leaving. All eight shifts and the night shift happen here. The Engineer rank keeps the old hall.

## The machines
| Name in code | Machine | Built on |
|---|---|---|
| `elevator` | Jar elevator | motor cabinet with all stops |
| `wrapper` | Pallet wrapper | motor cabinet |
| `cooler` | Cold store fan | motor cabinet |
| `compressor` | Big compressor with a tall tank | motor cabinet, first in the line |
| `stamp` | Crate stamp | PLC, valve and air |
| `forklift`, `stacker` | Forklifts: one that does not start, one that shakes | four cylinders, 12 V |
| `truck` | Harbour truck | V8 |

The electrics and the kinds of fault are the ones the player knows. New electrics would mean teaching in the middle of the final exam.

## Jette, the freelancer
- Hired from the ticket board, once in a shift, for one machine that is down. It takes a minute, while the player works somewhere else. If hers is the last machine, that minute passes at once.
- Price: a quarter of the fee of the shift. It is paid out of the player's savings when she is done, and until then it cannot be spent. Then the notes go up in a puff.
- Her machine needs no report and costs no stars. It goes on costing by the minute until she is done.
- She does not take a machine that only waits for the air or the power of another one.
- Too little money: the board says so and offers to sell something. Anything bought in the shop sells for half its price, there and in the shop. A second click confirms.

## Plan
1. Rules: `Shift.hire`, `Shift.help`, `sell`, with tests.
2. Data: machines, tickets, shifts and nights for the harbour, with the existing tests over every fault.
3. Pictures: `render/harbour.ts`, `render/harbourMachines.ts`, a second look for the press and the engines.
4. Jette: `render/jette.ts`, the board, the sale, the money going up in a puff (`render/payoff.ts`).
5. Play, fix, document, commit.

**Likely to go wrong, so tested or tried:** selling the clamp while it is in the hand; hiring for the machine in front of you; hiring for the last machine; spending the money before she is done; starting a tutorial or test mode while she works. The last ones are in `tests/play/jette.js`, for the browser.
