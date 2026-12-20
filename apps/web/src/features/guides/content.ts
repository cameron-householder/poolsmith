/**
 * The Oklahoma season guides: opening, summer care and closing. Plain English first, short
 * checklists, no doses (the plan works those out for your pool, from your test) and no
 * target numbers typed here (those come from the engine when the page is drawn, so a guide can
 * never disagree with the app).
 */

export interface GuideItem {
  /** Stable, so a ticked box is remembered even if the wording is improved later. */
  id: string;
  text: string;
}

export interface GuideSection {
  id: string;
  heading: string;
  /** One or two sentences before the list: why this part matters. */
  intro?: string;
  items: GuideItem[];
}

export interface Guide {
  slug: "opening" | "summer" | "closing";
  title: string;
  /** The search-result sentence, and the line under the title. */
  summary: string;
  /** When in the Oklahoma year this applies. */
  when: string;
  intro: string;
  /** Shown as a caution before the checklist: what Oklahoma's weather does to this job. */
  oklahoma: { title: string; text: string };
  sections: GuideSection[];
  /** Whether the guide shows the "where to aim" ranges. */
  showRanges: boolean;
}

export const GUIDES: Guide[] = [
  {
    slug: "opening",
    title: "Opening your pool for the season",
    summary:
      "A step-by-step checklist for opening a pool in Oklahoma: uncovering, equipment, cleaning and balancing the water before the first swim.",
    when: "Late March to April",
    intro:
      "Opening goes best in order: make it safe, bring the equipment back, clean, then balance the water. Skipping to the chemicals first is how a pool ends up green.",
    oklahoma: {
      title: "Watch for a late freeze",
      text: "Open once the hard freezes are over. A freeze after the pump is running can crack pipes and equipment, so check the forecast and keep the pump running on any night that could reach freezing.",
    },
    showRanges: true,
    sections: [
      {
        id: "safety",
        heading: "Before you uncover",
        intro: "Do these first, before anyone swims.",
        items: [
          {
            id: "fence",
            text: "Check that the fence and gate latch close and lock, and that any pool alarm works.",
          },
          {
            id: "drains",
            text: "Look at the drain covers and make sure none is cracked, loose or missing.",
          },
          {
            id: "cover-debris",
            text: "Clear leaves and standing water off the cover before you take it off, so they don't fall into the pool.",
          },
          {
            id: "cover-store",
            text: "Rinse the cover, let it dry completely, then fold it and store it where animals can't get at it.",
          },
        ],
      },
      {
        id: "equipment",
        heading: "Bring the equipment back",
        items: [
          {
            id: "power-off",
            text: "Switch the pump's power off at the breaker before you touch any equipment.",
          },
          {
            id: "fittings",
            text: "Put back the plugs, gauges, ladders and handrails you removed for the winter.",
          },
          {
            id: "level",
            text: "Fill the pool to the middle of the skimmer opening.",
          },
          {
            id: "inspect",
            text: "Look over the pump, filter and pipes for cracks and leaks, including any damage from a freeze. Call a pool pro if you find any.",
          },
          {
            id: "start",
            text: "Switch the power back on and start the pump following its manual. Note the filter's pressure reading, so you can tell later when it needs cleaning.",
          },
        ],
      },
      {
        id: "clean",
        heading: "Clean it",
        items: [
          {
            id: "skim",
            text: "Skim off leaves and debris, and empty the skimmer and pump baskets.",
          },
          { id: "brush", text: "Brush the walls, steps and floor." },
          { id: "vacuum", text: "Vacuum the floor." },
        ],
      },
      {
        id: "balance",
        heading: "Balance the water",
        intro:
          "Test first, then follow the plan in order. Chemicals go in one at a time, with the pump running.",
        items: [
          {
            id: "test",
            text: "Test the water and log it in Poolsmith. Use fresh test supplies: test chemicals and strips go out of date.",
          },
          {
            id: "look",
            text: "If the water is cloudy or green, say so when you log the test. The plan treats a green pool differently.",
          },
          {
            id: "plan",
            text: "Follow the plan one step at a time. Acid and chlorine are separate steps with a wait between, never added together or into the same spot.",
          },
          {
            id: "label",
            text: "Read the label on each product and follow it. If the label and the plan disagree, follow the label.",
          },
          {
            id: "retest",
            text: "Run the pump and test again after the waits. Repeat until the plan has nothing left to add.",
          },
          {
            id: "swim",
            text: "Swim only when the plan has nothing left to add, there's no “don't swim” warning, and you can clearly see the bottom drain.",
          },
        ],
      },
    ],
  },
  {
    slug: "summer",
    title: "Summer pool care in Oklahoma heat",
    summary:
      "What to do every week to keep a pool clear and safe through an Oklahoma summer: testing, sun and stabilizer, storms, water level and chemical safety.",
    when: "June to August",
    intro:
      "Heat and sun use up chlorine fast, and a pool can turn from clear to green in a few days. A short routine, done often, is easier than fixing a green pool.",
    oklahoma: {
      title: "Heat, sun and storms",
      text: "Long hot days burn off chlorine and warm water leaves scale more easily. Summer storms drop leaves, dirt and rain into the pool and change the balance, so test after a big one.",
    },
    showRanges: true,
    sections: [
      {
        id: "routine",
        heading: "Every week",
        items: [
          {
            id: "test-twice",
            text: "Test at least twice a week in the heat, and after a storm or a pool party. Log each test in Poolsmith.",
          },
          { id: "plan", text: "Follow the plan from your latest test, one step at a time." },
          {
            id: "label",
            text: "Read the label on each product and follow it. If the label and the plan disagree, follow the label.",
          },
          { id: "skim", text: "Skim the surface and empty the skimmer and pump baskets." },
          { id: "brush", text: "Brush the walls and steps, where algae starts first." },
          { id: "vacuum", text: "Vacuum the floor." },
          {
            id: "level",
            text: "Check the water level and top it up to the middle of the skimmer opening. Heat evaporates a lot of water.",
          },
          {
            id: "pressure",
            text: "Read the filter's pressure. If it is well above where it started, clean or backwash it as its manual says.",
          },
        ],
      },
      {
        id: "sun",
        heading: "Keep the chlorine working",
        intro:
          "Stabilizer (also called conditioner or CYA) shields chlorine from the sun. Too little and the sun burns chlorine off in hours; too much and the chlorine stops working well.",
        items: [
          {
            id: "stabilizer",
            text: "Keep stabilizer inside its range. If it rises above the top of the range, the only fix is replacing some of the water. Ask a pool pro how much.",
          },
          {
            id: "fc-moves",
            text: "Know that the free chlorine you need goes up as stabilizer goes up. Poolsmith works this out from your test.",
          },
          {
            id: "pump",
            text: "Run the pump long enough that all the water passes through the filter at least once a day. Many pools need eight hours or more in summer. Ask a pool pro about yours.",
          },
        ],
      },
      {
        id: "weather",
        heading: "After a storm",
        items: [
          {
            id: "lightning",
            text: "Get everyone out at the first thunder, and don't go back in until 30 minutes after the last.",
          },
          {
            id: "storm-clean",
            text: "Clear leaves and debris, empty the baskets and brush the walls.",
          },
          {
            id: "storm-test",
            text: "Test the water and log it. Heavy rain lowers chlorine and can change pH.",
          },
        ],
      },
      {
        id: "safe",
        heading: "Stay safe",
        items: [
          {
            id: "supervise",
            text: "Keep the gate latched, and keep children supervised whenever anyone is in or near the pool.",
          },
          {
            id: "store",
            text: "Store chemicals in their own containers with the lids closed, in a cool, dry place out of children's reach. Keep acid well away from chlorine.",
          },
          { id: "mix", text: "Never mix chemicals, and never add one to another." },
        ],
      },
    ],
  },
  {
    slug: "closing",
    title: "Closing your pool for the winter",
    summary:
      "A checklist for closing a pool in Oklahoma: choosing whether to close or keep running, balancing the water, equipment, the cover, the water level and winter checks.",
    when: "October to November",
    intro:
      "A pool that goes into winter clean and balanced comes out of it in much better shape. Most of the work is in the weeks before you cover it.",
    oklahoma: {
      title: "Oklahoma winters swing",
      text: "Cold snaps can freeze pipes even in a mild winter. Some owners close fully and some keep the pool open with the pump on a freeze guard. Which is right depends on your equipment, so check its manual or ask a pool pro.",
    },
    showRanges: true,
    sections: [
      {
        id: "decide",
        heading: "Decide how you'll winter it",
        items: [
          {
            id: "choose",
            text: "Choose between closing fully and keeping the pool open with the pump running, using your equipment's manual or a pool pro's advice.",
          },
          {
            id: "freeze-guard",
            text: "If you keep it open, make sure the pump will run on its own on freezing nights.",
          },
        ],
      },
      {
        id: "water",
        heading: "Clean and balance the water",
        intro:
          "Water that goes into winter in range is protected through it, and is much easier to bring back in spring.",
        items: [
          { id: "deep-clean", text: "Skim, brush and vacuum thoroughly." },
          { id: "test", text: "Test the water and log it in Poolsmith, then follow the plan." },
          {
            id: "label",
            text: "Follow the label on any winter chemical you add. Add products one at a time, never together.",
          },
        ],
      },
      {
        id: "equipment",
        heading: "Equipment and water level",
        items: [
          {
            id: "power",
            text: "Switch the power off at the breaker before you touch any equipment.",
          },
          {
            id: "drain-lines",
            text: "If you are closing fully, clear the water out of the pump, filter, heater and pipes as their manuals say. A pool pro can do this for you.",
          },
          {
            id: "level",
            text: "Set the water level as your cover's and equipment's instructions say.",
          },
          {
            id: "no-drain",
            text: "Don't drain the pool. An empty pool can be pushed up out of the ground by groundwater, and the surface can crack.",
          },
        ],
      },
      {
        id: "cover",
        heading: "Cover it",
        items: [
          { id: "cover-on", text: "Put the cover on and secure it all the way round." },
          {
            id: "fence",
            text: "Keep the fence and gate latched all winter. A cover is not a safety barrier unless it's made to be one.",
          },
          {
            id: "store",
            text: "Store chemicals in their own containers with the lids closed, in a cool, dry place out of children's reach. Keep acid well away from chlorine.",
          },
        ],
      },
      {
        id: "winter",
        heading: "Through the winter",
        items: [
          { id: "monthly", text: "Look at the pool once a month and after every hard freeze." },
          {
            id: "cover-clear",
            text: "Keep leaves and standing water off the cover. Pump off any water that collects.",
          },
          { id: "winter-level", text: "Watch the water level and top it up if it drops." },
          {
            id: "winter-test",
            text: "If the water starts to turn cloudy or green, test it and log it.",
          },
        ],
      },
    ],
  },
];

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
