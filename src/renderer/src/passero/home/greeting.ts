import type { Translate } from '@/i18n/use-translate'

/** One greeting, translated when shown; literal keys keep localization extraction aware of each. */
export type Greeting = (t: Translate) => string

type Slot = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night'

const GREETINGS: Record<Slot, readonly Greeting[]> = {
  morning: [
    (t) => t('passero.home.greet.goodMorning', 'Good morning'),
    (t) => t('passero.home.greet.morning', 'Morning'),
    (t) => t('passero.home.greet.coffee', 'Coffee and code?'),
    (t) => t('passero.home.greet.newDay', 'A new day. Where to start?')
  ],
  noon: [
    (t) => t('passero.home.greet.goodNoon', 'Good afternoon'),
    (t) => t('passero.home.greet.lunch', 'Had lunch yet?'),
    (t) => t('passero.home.greet.noonBreak', 'Quick break, or keep going?')
  ],
  afternoon: [
    (t) => t('passero.home.greet.goodAfternoon', 'Good afternoon'),
    (t) => t('passero.home.greet.backAgain', 'Back at it'),
    (t) => t('passero.home.greet.whatsNew', "What's new today?"),
    (t) => t('passero.home.greet.keepGoing', "Let's keep going")
  ],
  evening: [
    (t) => t('passero.home.greet.goodEvening', 'Good evening'),
    (t) => t('passero.home.greet.howWasDay', 'How was your day?'),
    (t) => t('passero.home.greet.wrapUp', 'Time to wrap up?')
  ],
  night: [
    (t) => t('passero.home.greet.lateNight', "It's late"),
    (t) => t('passero.home.greet.moonlight', 'A chat by moonlight'),
    (t) => t('passero.home.greet.nightOwl', 'Hello, night owl'),
    (t) => t('passero.home.greet.onYourMind', "What's on your mind tonight?")
  ]
}

const WEEKDAY_MORNING: Partial<Record<number, Greeting>> = {
  0: (t) => t('passero.home.greet.sunday', 'Writing on a Sunday?'),
  1: (t) => t('passero.home.greet.monday', 'Happy Monday'),
  5: (t) => t('passero.home.greet.friday', "It's Friday"),
  6: (t) => t('passero.home.greet.weekend', 'Happy weekend')
}

function slotOf(hour: number): Slot {
  if (hour >= 5 && hour < 11) {
    return 'morning'
  }
  if (hour >= 11 && hour < 13) {
    return 'noon'
  }
  if (hour >= 13 && hour < 17) {
    return 'afternoon'
  }
  return hour >= 17 && hour < 21 ? 'evening' : 'night'
}

/** Changes with the time of day; a weekday line leads the morning list on the days that have one. */
export function pickGreeting(date: Date): Greeting {
  const slot = slotOf(date.getHours())
  const weekday = slot === 'morning' ? WEEKDAY_MORNING[date.getDay()] : undefined
  const list = weekday ? [weekday, ...GREETINGS[slot]] : GREETINGS[slot]
  return list[date.getDate() % list.length]
}
