/** Circuit diagram for "Light one LED": battery, switch, resistor and LED in one loop. */
export const LED_LOOP = `<svg viewBox="0 0 380 186" role="img" aria-label="Circuit diagram: battery plus to switch, to 330 ohm resistor, to the long leg of the LED, and from its short leg back to battery minus">
<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
<path d="M60 96V36H112M152 36H204l5-10 10 20 10-20 10 20 10-20 10 20 5-10H330V90M330 116V168H60V110"/>
<path d="M40 96H80M50 110H70" stroke-width="3.4"/><path d="M112 36L148 18"/>
<path d="M314 90H346L330 114Z"/><path d="M314 116H346"/><path d="M352 92l12-9m-5 0h5v5M354 104l12-9m-5 0h5v5" stroke-width="1.7"/></g>
<g fill="currentColor"><circle cx="112" cy="36" r="3.4"/><circle cx="152" cy="36" r="3.4"/>
<g font-size="14" font-weight="600"><text x="88" y="92">+</text><text x="88" y="108">9 V battery</text><text x="132" y="60" text-anchor="middle">Switch</text><text x="234" y="66" text-anchor="middle">330 Ω</text><text x="306" y="108" text-anchor="end">Red LED</text></g>
<g font-size="12"><text x="322" y="80" text-anchor="end">long leg</text><text x="322" y="134" text-anchor="end">short leg</text></g></g></svg>`;
