// Ironing guide data. General guidance only: the garment's care label always wins.
// Heat levels follow the standard care-label dots (1 dot low, 2 dots medium, 3 dots high).
export const HEAT = {
  high:   { label: 'High',   dots: 3, temp: 'about 200 °C / 390 °F' },
  medium: { label: 'Medium', dots: 2, temp: 'about 150 °C / 300 °F' },
  low:    { label: 'Low',    dots: 1, temp: 'about 110 °C / 230 °F' },
  none:   { label: 'None',   dots: 0, temp: null },
};

export const IRON_GENERAL = [
  'Check the care label first. If it shows a crossed-out iron, do not iron it.',
  'Test the heat on a hidden spot (inside hem or seam) before the visible parts.',
  'Never leave a hot iron resting on fabric, and unplug it when you finish.',
];

// group "main" shows first; "more" sits behind a "More items" toggle so the list stays short
export const IRON_ITEMS = [
  { id: 'cotton-shirt', label: 'Cotton shirt', group: 'main', heat: 'high', steam: 'Yes. Iron while slightly damp.', cloth: false,
    steps: ['Fill the iron with water and let it heat up fully.', 'Lightly spray the shirt if it is bone dry.', 'Collar first: underside, then top side, working from the points inward.', 'Cuffs next: open them flat, inside first, then outside.', 'Sleeves: lay each one flat along its seam and press.', 'Shoulders: drape over the narrow end of the board.', 'Back, then each front panel, using the tip of the iron around the buttons.', 'Put it on a hanger straight away and fasten the top button.'],
    avoid: ['Scrubbing back and forth, which stretches the fabric.', 'Ironing over buttons.'], tip: 'Press, lift, move. Short presses give a smoother finish than long drags.' },
  { id: 'wool-suit', label: 'Wool suit jacket or trousers', group: 'main', heat: 'medium', steam: 'Yes, but through a cloth.', cloth: true,
    steps: ['Brush off lint and set the iron to the wool or medium setting.', 'Always put a clean cotton cloth between the iron and the wool to avoid shiny marks.', 'Trousers: pull the pockets out and press them flat, then do the waistband.', 'Line up the leg seams and press each leg in sections from top to bottom, lifting the iron each time.', 'Jacket: hang it on a sturdy hanger and steam it, holding the iron 2 to 3 cm away.', 'Sleeves: press over a rolled towel so you do not make a hard crease.', 'Shape the lapels with your hand and steam. Do not press the lapel roll flat.', 'Let the suit hang for about 10 minutes before you wear it.'],
    avoid: ['Ironing wool directly without a cloth.', 'Pressing hard on padded shoulders and the chest.', 'Ironing over stains, because heat can set them.'], tip: 'Steaming a suit on a hanger is gentler than pressing it flat.' },
  { id: 'silk-tie', label: 'Silk tie', group: 'main', heat: 'low', steam: 'No direct steam, it can leave water marks.', cloth: true,
    steps: ['Check the label. Many silk ties are dry-clean only.', 'Set the iron to its lowest silk setting with the steam off.', 'Slide a strip of thin card inside the wide end so the seam does not print through.', 'Lay the tie flat, back side up, and cover it with a thin cotton cloth.', 'Press lightly along the length, lifting and moving the iron.', 'Roll it loosely or hang it to store.'],
    avoid: ['Ironing the front directly.', 'Spraying water on silk.', 'Pressing hard along the edges, which leaves sharp lines.'], tip: 'For light wrinkles, hang the tie in a steamy bathroom instead of ironing.' },
  { id: 'linen', label: 'Linen shirt or trousers', group: 'main', heat: 'high', steam: 'Yes, plenty. Iron while damp.', cloth: false,
    steps: ['Use the hottest setting your iron has for linen and plenty of steam.', 'Iron while the linen is still damp. Spray it if it has dried.', 'For dark colours, iron inside out to avoid shine.', 'Press the seams, collar and cuffs first, then the large panels.', 'Hang it until it is completely dry before wearing.'],
    avoid: ['Ironing bone-dry linen.', 'Wearing it while it is still damp from the iron.'], tip: 'A relaxed, slightly creased look is normal for linen.' },
  { id: 'knit', label: 'Wool or cashmere sweater', group: 'main', heat: 'low', steam: 'Steam only, held above the knit.', cloth: true,
    steps: ['Check the label. Many knits should be steamed, not pressed.', 'Lay the sweater flat on a clean towel and shape it by hand.', 'Hold the iron 1 to 2 cm above the knit and steam it. Do not rest the iron on it.', 'If you must press, use low heat with a damp cloth and lift the iron each time.', 'Let it dry flat before folding.'],
    avoid: ['Pressing ribbed cuffs and hems flat.', 'Hanging a wet knit, which stretches it.'], tip: 'A fabric shaver removes pilling better than an iron removes wrinkles.' },
  { id: 'poly-shirt', label: 'Polyester shirt', group: 'main', heat: 'low', steam: 'Light steam is fine. Little is needed.', cloth: false,
    steps: ['Set the iron to the low or synthetics setting.', 'Turn the shirt inside out if the fabric looks shiny.', 'Press quickly in short passes, collar and cuffs first.', 'Hang it straight away.'],
    avoid: ['High heat, which can melt or mark polyester.', 'Leaving the iron in one spot.'], tip: 'Poly-cotton blends are often fine on medium. Follow the label.' },
  { id: 'denim', label: 'Denim', group: 'more', heat: 'high', steam: 'Yes, with a damp cloth for stubborn creases.', cloth: false,
    steps: ['Turn dark denim inside out to avoid shine.', 'Press with steam, working in sections.', 'Go slowly around buttons and rivets, because metal gets very hot.', 'Let it cool before wearing.'],
    avoid: ['Ironing over metal rivets for long.'], tip: null },
  { id: 'pocket-silk', label: 'Silk pocket square', group: 'more', heat: 'low', steam: 'No direct steam.', cloth: true,
    steps: ['Set the iron to the lowest silk setting, steam off.', 'Place the square face down on a clean towel and cover it with a thin cloth.', 'Press lightly and lift. Do not slide the iron.'],
    avoid: ['Ironing the front directly.', 'Water drops, which leave marks.'], tip: null },
  { id: 'pocket-cotton', label: 'Cotton or linen pocket square', group: 'more', heat: 'high', steam: 'Yes.', cloth: false,
    steps: ['Iron it while slightly damp, with steam.', 'Press flat, then fold it the way you plan to wear it.', 'Press the fold lightly to hold the shape.'],
    avoid: [], tip: null },
  { id: 'leather-belt', label: 'Leather belt', group: 'more', heat: 'none', steam: 'None.', cloth: false,
    steps: ['Do not iron leather. Heat can crack, shrink or mark it.', 'To relax creases, hang the belt flat or roll it loosely overnight.', 'Wipe it with a slightly damp cloth.', 'Add a little leather conditioner if it looks dry.'],
    avoid: ['Heat of any kind, including a hair dryer on hot.'], tip: null },
];