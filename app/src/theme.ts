import type { FontVariant } from "react-native";

/*
DIRECTION CONTRACT — seed 02d0b60b (impeccable, direction scope, operate mode)

THESIS: A recovery instrument for an active peptide protocol — the readout you
check like a wearable, not a form you fill like a clinic. Refuses the light
health-app card grid.

OWN-WORLD: Near-black graphite ground; panels split by 1px hairline seams and
one step of elevation, never shadow stacks. One signal green carries adherence
and primary action; a luminous trace blue belongs to data lines only. Big
light-weight semi-condensed numerals; small tracked uppercase labels; drawn
1.75px stroke icons. State is always a drawn mark plus color, never hue alone.

STORY: The user opens to tonight's readout, sees at a glance what's due and
what's logged, acts in under twenty seconds, and trusts the instrument.

FIRST VIEWPORT: Adherence ring dominant top-center with light numerals inside;
day stamp above; due-dose rows below as panel rows with drawn state marks;
primary action is the row itself.

FORM: The Recovery Dashboard — wearable-recovery screen language. Rank 1 of 7
on the grounded list, chosen by the user over the assigned rank-3 direction.

FINISH: unreviewed and undocumented is unfinished; this build ends with the
finish review, the verdict, DESIGN.md, and every shipping raster carrying its
provenance.
*/

/*
Blue leads, green supports.

The previous palette was near-black with a saturated mint accent. That pairing
reads as console-game or fitness-tracker rather than clinical, and the green
was doing four unrelated jobs at once — primary action, adherence, logged
state and the streak — so it carried no particular meaning anywhere.

Now: a near-white ground, a deep sea-blue that leads every action and
measurement, and a single muted green reserved for "this is done". The
neutrals carry a blue bias rather than being pure grey, so they read as
chosen rather than defaulted.

Every text colour below was checked against the surface it sits on. The
tertiary ink is #5A7183 rather than something quieter because the obvious
choice (#6B8296) measures 3.99:1 on white — under the 4.5:1 floor for body
text, and this app puts real information in that step.
*/
export const colors = {
  /*
    Ground & surfaces, carrying the brand teal rather than sitting next to it.

    The page was #FBFCFD against #FFFFFF panels — about a 1% difference, so
    the app read as one undifferentiated sheet of white and the teal had
    nowhere to live except a few buttons. The page is now a pale teal wash,
    which does two jobs at once: the colour is present on every screen
    without being applied to anything, and white panels genuinely lift off
    it (1.15:1 — slight, but enough to separate without a shadow).

    Hairlines and wells are tinted from the same hue, so nothing in the
    neutral range is a plain grey.
  */
  bg: "#E6F2F1",
  panel: "#FFFFFF",
  panelRaised: "#F0F8F7",
  hairline: "#CFE4E2",
  hairline2: "#A5CCC9",
  /** The unfilled part of the adherence ring. 1.51:1 on a white panel —
      faint, but enough that the gauge reads as a gauge at 0%. */
  track: "#BCD8D5",

  /*
    Ink, biased teal to match. Every step was checked against the PAGE, not
    just the panel, because the page is the darker of the two and a value
    that passes on white can still fail there.

    ink 13.1:1 · ink2 6.1:1 · ink3 4.7:1 on the page. ink3 is #4D7174 rather
    than anything lighter because the obvious choices (#5C8386, #52777A)
    measure 3.6-4.3:1 on this ground — under the floor, and real information
    lives in that step.
  */
  ink: "#0C2B2E",
  ink2: "#3A5F62",
  ink3: "#4D7174",

  /*
    Signal — the lead, and the brand colour.

    #56B0AD is the chosen teal and it is a FILL, not a drawing colour: it
    measures 2.56:1 on white, under the 4.5:1 floor for text and under even
    the 3:1 floor for icons and hairlines. Navy on it is 6.53:1, so it holds
    dark text comfortably — a light-teal button with navy type rather than
    the usual saturated button with white type.

    Anything that has to be legible against white — label text, an icon
    stroke, a 2px rule — uses signalInk instead: the same hue darkened to
    5.50:1. One colour family, two jobs, neither one guessed.
  */
  signal: "#56B0AD",
  signalInk: "#257471",
  signalDim: "#A9D8D6",
  signalFaint: "#DCF0EE",
  onSignal: "#0C2B2E",

  /*
    Trace — the support. One job: this dose is logged, this day was kept.
    5.3:1 on the page, so it is safe as small text and not only as a fill.

    MEASURED LIMIT: trace and signalInk are 2.9 ΔE apart (OKLab, ×100). The
    separability floor for two colours carrying different identities in one
    graphic is 15. These two are, to a viewer, the same colour. They are both
    fine as INK — each is legible on its own — but they cannot be the two
    series in a chart, and a gradient from one to the other renders as a flat
    fill. Never pair them to mean two different things.
  */
  trace: "#1C6E61",
  traceFaint: "#DCEFEA",

  /*
    Ordinal ramp, for anything that encodes "more" vs "less" — density of
    doses, recency of an injection site.

    These are new tokens because NO existing pale teal can be the light end:
    signalFaint is 1.18:1 on white, signalDim 1.56:1, track 1.51:1, all under
    the 2:1 floor, so a three-step ramp built from them would have an
    invisible lightest step. #56B0AD can't be a step either — there is no room
    between "clears 2:1" and "0.06 lighter than the next step down". It stays
    the brand fill and nothing else.

    Validated: monotone lightness, every adjacent pair ≥0.06 ΔL, one hue,
    light end 2.12:1 on white. The dark end is signalInk.
  */
  rampLight: "#74BFBC",
  rampMid: "#3F918E",

  /*
    Semantic. Both checked against the tinted page rather than white:
    amber 5.3:1, red 6.3:1.

    MEASURED LIMIT: under deuteranopia these two are 2.2 ΔE apart — "site used
    recently" and "dose missed" become the same colour for roughly one man in
    twelve. They are 11.9 apart in normal vision, which is itself under the
    floor. So neither may ever be the only difference between two states: both
    always ship with a drawn mark. The direction contract at the top of this
    file already said that; this is the measurement proving it load-bearing.
  */
  amber: "#8A5806",
  amberFaint: "#F7EEDC",
  red: "#A8231C",
  redFaint: "#F8E6E4",

  /*
    The boundary of anything you can touch.

    hairline2 (#A5CCC9) was doing this job on every text input, every
    unselected chip and every control edge, and it measures 1.74:1 on a white
    panel. WCAG 1.4.11 asks 3:1 for the boundary of a UI component, and that
    criterion exists precisely for this case: an input whose edge you cannot
    find is an input you cannot see is an input.

    #48908C is the same hue carried down to L=0.232 — 3.72:1 on panel, 3.45:1
    on panelRaised, 3.25:1 on the page. hairline and hairline2 stay, but only
    for seams between things, never for the edge of a control.
  */
  edge: "#48908C",

  /*
    Modal scrims. These were rgba(11,31,51,...) in five places — a navy left
    over from the palette before this one, so every sheet in the app dimmed
    the screen toward a blue the theme no longer contains. Derived from
    colors.ink now, so they dim toward the app's own darkest value.
  */
  scrim: "rgba(12,43,46,0.42)",
  scrimStrong: "rgba(12,43,46,0.62)",
} as const;

/*
Barlow, at two weights: 400 Regular and 500 Medium. One family, one cut.

A low-contrast grotesk drawn from the lettering on Californian public
infrastructure — road signs, transit, municipal plates — which is the reason
it earns this surface. That origin makes it a face designed to be read fast
and at a glance by someone who is not concentrating, which is exactly the
posture of a person logging a dose. Even stroke weight, so it holds at the
11px tracked labels and 13px metadata this app is mostly made of, and a tall
x-height that keeps 13px readable.

TWO WEIGHTS, NOT FOUR. The keys below are role names, not weight
declarations: `semibold` and `bold` both resolve to Barlow Medium, and no
600 or 700 is loaded anywhere in the app. Emphasis here is carried by size,
colour and tracking, which the nine-step ramp and the ink scale already do;
a third weight would be a second and weaker way to say the same hierarchy.
The role keys are kept because roughly a hundred call sites ask for
`font.bold`, and none of them had to churn to make the above true.

NO CONDENSED CUT. The numeral roles are Barlow at those same two weights.
Barlow Semi Condensed drove the instrument readouts and no longer does, so a
long figure like "1,250 mcg" sets at full width and takes more of its row
than it used to — worth watching on the dose rows at 430px, which is where
the condensed cut was earning its place. The figures are still tabular:
Barlow carries `tnum`, which TABULAR below switches on, so columns line up
and a counting readout does not jitter sideways.

Previously IBM Plex Sans with IBM Plex Sans Condensed, and before that
Cormorant Garamond. Barlow at 400/500/600/700 with BarlowSemiCondensed
300/500 was the set before all of them.
*/
export const font = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",

  /*
    Emphasis roles. Both are Barlow Medium — see TWO WEIGHTS above. They stay
    as separate keys so the call sites keep saying what they mean rather than
    what they weigh, and so a heavier cut can be reintroduced in one place.
  */
  semibold: "Barlow_500Medium",
  bold: "Barlow_500Medium",

  /*
    The instrument numerals. No separate cut any more: a figure is Barlow at
    the same two weights as the prose around it, set tabular by TABULAR.
  */
  numeral: "Barlow_400Regular",
  numeralMedium: "Barlow_500Medium",
  /*
    The display voice, and the only serif in the app.

    Everything was one sans at six weights, which leaves a screen no way to
    say "this is the question" except by making the sans bigger. A second
    voice does it in one move, and a high-contrast serif against Barlow's
    even, signage-grade sans is a contrast of kind rather than of degree.

    Display sizes only. Instrument Serif has a single weight and a hairline
    thin stroke, so below about 24px it goes grey and loses legibility. There
    is no serif body role and there should not be one: titles and questions
    take it, every number, label and sentence stays sans.
  */
  display: "InstrumentSerif_400Regular",
} as const;

/*
TYPE RAMP — 13 / 14 / 16 / 17 / 20 / 24 / 32 / 38 / 52.

Nine steps with real jumps between them, because this is an Operate surface:
scanability and a stable role scale beat expressive range. Every role below
resolves to one of those nine sizes — no half-points, no per-screen nudging.
Roles are named for the job they do, so a screen asks for `type.statLg` rather
than re-deciding what 38px means.

Light text on a near-black ground needs a touch more line height and tracking
than the same face would on white; that compensation lives here, once.
*/
/*
  Tabular figures.

  Proportional digits give each numeral its own width — a 1 is narrow, a 0 is
  wide — so a column of numbers doesn't line up and a counting readout jitters
  sideways as it ticks. Tabular figures share one advance width, which is why
  every instrument, spreadsheet and ledger uses them.

  This is not on by default in any font, including Barlow. The comment above
  claimed the numerals were "tabular" for a month while nothing switched the
  feature on, which is the kind of thing only a column of 111 above 999 shows.
*/
const TABULAR = { fontVariant: ["tabular-nums"] as FontVariant[] };

export const type = {
  // Instrument readouts. The numerals ARE the product on this surface —
  // density is the point, not a pattern to be designed away.
  /*
    display and statLg are PROPORTIONAL on purpose. Tabular figures exist to
    make a column line up; at 52px, standing alone, they just make a number
    like 121 look gappy, because the 1s are padded out to the width of a 0.
    The rule is: tabular wherever figures stack, proportional wherever one
    figure stands by itself.
  */
  display: { fontFamily: font.numeral, fontSize: 52, color: colors.ink, letterSpacing: -0.5 },
  statLg: { fontFamily: font.numeral, fontSize: 38, color: colors.ink, letterSpacing: -0.5 },
  // These two do appear in columns — dose lists, stat pairs, chart ticks.
  statMd: { fontFamily: font.numeral, fontSize: 32, color: colors.ink, letterSpacing: -0.5, ...TABULAR },
  statSm: { fontFamily: font.numeralMedium, fontSize: 20, color: colors.ink, letterSpacing: 0.3, ...TABULAR },

  /** A dose's unit: always present, always subordinate to the number. */
  unit: { fontFamily: font.medium, fontSize: 14, color: colors.ink3 },

  // Voice
  title: { fontFamily: font.bold, fontSize: 24, color: colors.ink, letterSpacing: -0.2 },
  heading: { fontFamily: font.semibold, fontSize: 17, color: colors.ink },
  headingSm: { fontFamily: font.semibold, fontSize: 16, color: colors.ink },

  // Reading
  body: { fontFamily: font.regular, fontSize: 16, color: colors.ink2, lineHeight: 23 },
  bodySm: { fontFamily: font.regular, fontSize: 14, color: colors.ink2, lineHeight: 20 },

  /*
    Supporting text, and the floor of the ramp.

    These were 11px, Medium, tracked out and set in capitals: the small grey
    tracked label is the most recognisable mark of a generated interface, and
    at 11px Barlow it was also hard to read. Apple's 11pt and Material's 11sp
    are floors for tab glyph captions, not for sentences. Nothing in this app
    now sets text below 13px, nothing is tracked, and section labels are
    sentence case. Hierarchy comes from size and weight first and the one
    secondary ink second.
  */
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: colors.ink3 },
  meta: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.ink3 },
  metaSm: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.ink3 },

  // Controls
  button: { fontFamily: font.bold, fontSize: 16, color: colors.ink },
  buttonSm: { fontFamily: font.bold, fontSize: 14, color: colors.ink },

  // One error voice, so a failure reads the same everywhere it can happen.
  error: { fontFamily: font.medium, fontSize: 14, color: colors.red, lineHeight: 20 },
} as const;

/*
Tight corners.

These were 8/12/16/20, which put 44 elements at a 12px radius and left the
buttons reading as pills. Rounded corners everywhere is what makes an
interface feel like a friendly app rather than an instrument — it was doing
more of that work than either the palette or the typeface.

Clinical software sits around 4-6px: enough to avoid a hard CAD edge,
not enough to read as soft.
*/
export const radii = {
  /** Hairline details — rules, ticks, segment ends. */
  hair: 2,
  sm: 4,
  md: 6,
  lg: 8,
  xl: 10,
  /** Sheet tops only. Larger than the scale because a sheet reads as a
      sheet by its corner, and four files were hardcoding 14 for this. */
  sheet: 14,
} as const;

/*
SPACING — a 4pt grid, used through `space` rather than typed per call site.

The steps are deliberately uneven at the top (24 → 32 → 40) so separation
between groups can outrun separation within one. Tight groups, generous
separation, more room above a heading than below it.
*/
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  screen: 40,
} as const;

/** Minimum tappable edge. Anything interactive clears this. */
export const HIT = 44;

export const panel = {
  backgroundColor: colors.panel,
  borderWidth: 1,
  borderColor: colors.hairline,
  borderRadius: radii.xl,
} as const;
