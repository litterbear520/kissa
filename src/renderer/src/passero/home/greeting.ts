/** A greeting string: its i18n key and the English fallback. */
export type Greeting = { key: string; fallback: string }

type Slot = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night'

const g = (key: string, fallback: string): Greeting => ({
  key: `passero.home.greet.${key}`,
  fallback
})

const GREETINGS: Record<Slot, readonly Greeting[]> = {
  morning: [
    g('goodMorning', 'Good morning'),
    g('morning', 'Morning'),
    g('coffee', 'Coffee and code?'),
    g('newDay', 'A new day. Where to start?')
  ],
  noon: [
    g('goodNoon', 'Good afternoon'),
    g('lunch', 'Had lunch yet?'),
    g('noonBreak', 'Quick break, or keep going?')
  ],
  afternoon: [
    g('goodAfternoon', 'Good afternoon'),
    g('backAgain', 'Back at it'),
    g('whatsNew', "What's new today?"),
    g('keepGoing', "Let's keep going")
  ],
  evening: [
    g('goodEvening', 'Good evening'),
    g('howWasDay', 'How was your day?'),
    g('wrapUp', 'Time to wrap up?')
  ],
  night: [
    g('lateNight', "It's late"),
    g('moonlight', 'A chat by moonlight'),
    g('nightOwl', 'Hello, night owl'),
    g('onYourMind', "What's on your mind tonight?")
  ]
}

const WEEKDAY_MORNING: Partial<Record<number, Greeting>> = {
  0: g('sunday', 'Writing on a Sunday?'),
  1: g('monday', 'Happy Monday'),
  5: g('friday', "It's Friday"),
  6: g('weekend', 'Happy weekend')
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
