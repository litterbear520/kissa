import './model-picker.css'

/**
 * The model picker's lit edge. Put it last inside a popover marked `data-passero-model-picker`;
 * it draws that popover's border in the color of the effort level shown inside it.
 */
export function PasseroEnergyBorder(): React.JSX.Element {
  return <span aria-hidden data-passero-energy="" />
}
