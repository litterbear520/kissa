export const HOOKS = [
  {
    file: 'src/renderer/src/components/agent/AgentLaunchPickerDropdown.tsx',
    contains: [
      "import { PasseroAgentTabs } from '@/passero/model-picker/PasseroAgentTabs'",
      'const Rail = isSwitcher ? PasseroAgentTabs : AgentPickerAgentRail',
      '<Rail'
    ],
    why: 'The in-chat model picker (switcher variant) shows its agents as a row of tabs over the search and models, as in the Passero prototype; the launch variant keeps the upstream rail.',
    onConflict:
      "Keep upstream's version, then render PasseroAgentTabs instead of AgentPickerAgentRail when variant is 'switcher'. If upstream adds props to AgentPickerAgentRail, give PasseroAgentTabs (src/renderer/src/passero/model-picker/PasseroAgentTabs.tsx) the same props and behavior."
  },
  {
    file: 'src/renderer/src/components/agent/AgentLaunchSetupFooter.tsx',
    contains: [
      "import { PasseroEffortArea } from '@/passero/model-picker/PasseroEffortArea'",
      '<PasseroEffortArea',
      'busy={optionWriteInFlight}'
    ],
    why: "The switcher's effort footer is Passero's effort section: the level name over a quiet track, with Ultracode or Persistent as a switch, and the level that lights the popover's energy border. While an option write is in flight the section waits, as upstream's option bar does.",
    onConflict:
      "Keep upstream's version, then return <PasseroEffortArea entry options busy onSet /> from the density === 'switcher' branch of AgentLaunchSetupSelectFooter, with busy={optionWriteInFlight} and onSet returning while optionWriteInFlight, else turning each pick into optionEdit(entry, option, value, currentModel) for onEdit. If upstream adds controls or write states to that footer, add them to PasseroEffortArea."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickers.tsx',
    contains: [
      "import { PasseroEnergyBorder, sayPasseroOption } from '@/passero/model-picker/composer-picker-hooks'",
      'nativeChatOptionValuesLabel(options, sayPasseroOption)',
      "nativeChatSessionChoiceLabel(effortChoice, sayPasseroOption, 'effort')",
      'harnessSwitchOptionsLabel(pendingSwitch, liveOptionsLabel, sayPasseroOption)',
      'effortLevel={pendingSwitch ? pendingSwitch.effort : effortChoice?.value}',
      'data-passero-model-picker=""',
      'w-[min(20rem,var(--radix-popover-content-available-width))]',
      '<PasseroEnergyBorder />'
    ],
    why: "The composer's model popover is 20rem wide with Passero's energy border, the pill names effort levels in English in every language, and the pill colors the level it names.",
    onConflict:
      "Keep upstream's version, then put back: the sayPasseroOption say for the pill's options label (live and pending switch) and for its tooltip's effort name and trigger copy, the effortLevel prop on the trigger, data-passero-model-picker and the 20rem switcher width on PopoverContent, and <PasseroEnergyBorder /> as PopoverContent's last child."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickerTrigger.tsx',
    contains: ['effortLevel?: string', 'data-passero-effort={props.effortLevel}'],
    why: "The composer pill's effort label carries its level, so Passero's model-picker.css colors it and rings the pill from Extra high up.",
    onConflict:
      "Keep upstream's version, then take the effortLevel prop again and set data-passero-effort={props.effortLevel} on the span that shows optionsLabel."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatEffortSlider.tsx',
    contains: [
      '<span aria-hidden className="relative grid max-w-24 shrink-0 text-xs font-medium">',
      'w-[1000%] rounded-full bg-primary',
      'data-effort-thumb=""'
    ],
    why: "Passero's effort section reuses this slider unchanged and styles it from outside: PasseroEffortArea hides the label column (the slider's first child span) and src/renderer/src/passero/model-picker/model-picker.css colors the fill through [role='slider'] > span:first-child > span > span, sizes gradients to a tenth of the 1000% fill strip, and recolors the thumb.",
    onConflict:
      "Keep upstream's version. If the label column, the fill strip's width or nesting, or the thumb marker changed, update the [&>span:first-child]:hidden class in PasseroEffortArea.tsx and the slider selectors in model-picker.css to match, then check the picker fixtures (pnpm fixtures:shot passero/model-picker/PasseroModelPicker --theme both)."
  }
]
