/*
The first-run sequence: intro → survey → quote → tour → app.

The intro came later than the rest and fixed something embarrassing: the app
opened on a form. The very first thing anyone saw was a question about their
date of birth, asked by a product that had not yet said a word about what it
was for or what it would do with the answer.

Phase is derived from the server, not held only in local state, so closing the
app mid-way resumes in the right place rather than starting over or skipping
ahead. `onboardedAt` and `tourCompletedAt` are tracked separately precisely so
someone can finish the survey, skip the tour, and not be sent back through the
questions.
*/
import { useCallback, useState } from "react";
import { View } from "react-native";
import { MainTabs } from "../navigation/MainTabs";
import { IntroScreen } from "./IntroScreen";
import { OnboardingScreen } from "./OnboardingScreen";
import { TourProvider, type TourStop } from "../components/tour";
import { useUpdateProfile } from "../lib/queries";
import { useAuthStore } from "../store/authStore";
import { navigateToTab } from "../navigation/navRef";
import { Fade } from "../components/motion";
import { colors } from "../theme";

/**
 * The tour. Each stop names a real control rather than describing the screen
 * in the abstract, because the thing being taught is where to tap.
 */
const STOPS: TourStop[] = [
  {
    id: "today-body",
    tab: "Today",
    title: "Today",
    body:
      "Tap your body where a dose went. A filled mark with a number is something you logged today, " +
      "and the key underneath says which peptide it was. The dashed ring is where your rotation goes " +
      "next, and that site is named under the figure.",
  },
  {
    id: "stack-add",
    tab: "Stack",
    title: "Stack",
    body:
      "Everything you're running, with its dose, schedule and any on/off cycle.",
    requiresAction: true,
    actionHint: "Tap Add and enter something you're taking.",
  },
  {
    id: "stack-calendar",
    tab: "Stack",
    title: "Schedule",
    body:
      "The month, under your stack. Tap any day to see what it owed and what actually went in.",
    // Only drawn once there is a stack to draw it for, so a user who
    // skipped the step above never meets a caption pointing at nothing.
    skipIfMissing: true,
  },
  {
    id: "progress-checkin",
    tab: "Progress",
    title: "Progress",
    body:
      "Weight, energy and mood, with photos if you want them. The chart builds the trend.",
  },
  {
    id: "fuel-log",
    tab: "Fuel",
    title: "Fuel",
    body:
      "What you ate, and when. Numbers are optional. Each entry says how long after which " +
      "dose it went in.",
  },
  {
    id: "care-invite",
    tab: "Care",
    title: "Care",
    body:
      "Invite someone to see your record. You pick what they can see, they get a code, and you " +
      "can end it whenever you want.",
  },
];

/*
  THE QUOTE SCREEN IS GONE.

  It sat between the survey and the tour and its own header said its whole
  job was "to mark a boundary: the questions are over, the app starts now".
  A boundary is a transition, not a screen, and it was spending about two
  seconds of staged animation plus a tap to say so.

  What it showed was a borrowed proverb over a green wash. The only
  randomised evidence for affirmations in a health app is for REPEATED
  SELF-affirmation, where the participant writes about their own values four
  times across a month; that trial reported a borderline effect (p=.04, and
  its authors call it underpowered at n=127) and found NO reduction in
  dropout at all. None of that transfers to one stranger's aphorism shown
  once, before the user has logged anything.

  It also fought the product. This app's whole claim is that it records and
  does not advise, and it is most credible when it is mute. An inspirational
  quote is the single clearest signal that a health app is a wellness
  product rather than an instrument, and it is the fastest thing on the
  screen for a sceptical reader to dismiss.

  The transition it marked still happens. It is now what it always was: a
  fade, which the Fade wrapper below already does.
*/
type Phase = "intro" | "survey" | "tour";

export function FirstRun() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useUpdateProfile();

  // Someone who already answered the survey but bailed on the tour resumes
  // at the tour, not back at the questions.
  const [phase, setPhase] = useState<Phase>(user?.onboardedAt ? "tour" : "intro");

  const goToTab = useCallback((tab: TourStop["tab"]) => {
    navigateToTab(tab);
  }, []);

  const finishTour = useCallback(() => {
    // Fire and forget: a failed write means they see the tour once more, which
    // is a far better failure than blocking entry to the app.
    updateProfile.mutate({ tourCompleted: true });
  }, [updateProfile]);

  if (phase === "intro") {
    return (
      <Fade style={{ flex: 1 }}>
        <IntroScreen onDone={() => setPhase("survey")} />
      </Fade>
    );
  }

  if (phase === "survey") {
    return (
      <Fade style={{ flex: 1 }}>
        <OnboardingScreen onDone={() => setPhase("tour")} />
      </Fade>
    );
  }


  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TourProvider stops={STOPS} onFinish={finishTour} onTabChange={goToTab}>
        <MainTabs />
      </TourProvider>
    </View>
  );
}
