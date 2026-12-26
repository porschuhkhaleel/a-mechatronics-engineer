# Lead engineer rank: design

Place: Works 2 at the harbour, with its own machines and a freelancer for hire: see [harbour-design.md](harbour-design.md). Boss: Rosalinde.

## A shift
A job of this rank is a shift: two to four tickets, one clock. A ticket is an ordinary job (its own bench, goal, faults and boss) plus a price per minute.
- The board lists the tickets: who, what they say, what a minute costs, and where the machine gets its air or its power from. The player goes wherever they like, whenever they like. A bench left behind waits as it was.
- Every open ticket costs money by the minute until its machine works. The ship leaves at a fixed time: done before that pays a bonus. Losses never eat more than 60 % of the fee. Paperwork stops the clock, and relaxed mode removes it.
- At the end the shift says what the order cost, and what the best order would have cost with the same minutes of work. That is the lesson in one honest number.

## Linked trouble
- Between tickets: a machine can get its air or its phases from another ticket's machine. While that one is down, the pressure or the phase really is missing at the terminals here. Nothing in this cabinet is broken, and the meter says so.
- Inside one machine: a cable that has rubbed through to the frame has blown its fuse. A new fuse alone blows again.
- Misleading: a shorted valve coil pulls the 24 V down, so it is the PLC that goes dark. And the people who report a fault are sure what it is, and wrong.

## Shifts
1. Two at once: price per minute decides.
2. The loudest one: whoever shouts is not whoever costs.
3. No air: the dear ticket waits for a cheap one.
4. The fuse that died twice: cause before consequence.
5. Everybody knows what it is: three confident wrong diagnoses.
6. Half the hall hums: three tickets, one cause.
7. Everybody wants you: four tickets, nothing linked, little time.
8. The biggest order of the year: everything stands, and it hangs together. Then the ending.

## Night shift
Opens after the finale and never ends. Every night draws tickets, faults and links at random, and gets fuller: two tickets at first, four later. A night done before the ship leaves adds to the run, a late one ends it. The best run is kept.

## Code
- `sim/links.ts`: what is missing at the terminals while another machine is down.
- `game/shift.ts`: clock, costs, order, stars and pay of a shift. Pure, no pictures.
- `content/leadJobs.ts`, `content/nightShift.ts`: the tickets and the random nights.
- `game.ts` keeps one frozen bench per ticket, with the same snapshot that tutorials use.

## Since 1.2.0

- No "Solve it for me" in this rank. Every problem has three hints, from where to look to what to do, and they cost nothing.
- A right-click keeps a push button pushed, so one mouse can hold both hand buttons and still carry the gauge.
